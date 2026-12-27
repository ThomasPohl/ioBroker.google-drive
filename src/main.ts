import * as utils from '@iobroker/adapter-core';

import { DriveUtils, type FileStorage } from './lib/drive';
import { COMMAND_REGISTRY } from './lib/commandRegistry';
import { COMMANDS, HELP } from './lib/help';
import { buildWatchTargets, FolderWatcher, pollIntervalMs, type WatchTarget } from './lib/folderWatcher';

/** Waiting time before the first new connection attempt; it doubles with every failure up to the maximum */
const RECONNECT_MIN_MS = 60_000;
const RECONNECT_MAX_MS = 5 * 60_000;

/**
 * The adapter class
 */
class GoogleDrive extends utils.Adapter {
    private drive: DriveUtils;
    private watcher: FolderWatcher | undefined;
    private watchTargets: WatchTarget[] = [];
    private pollTimer: ioBroker.Timeout | undefined;
    private reconnectTimer: ioBroker.Timeout | undefined;
    private googleConnected = false;
    private checking = false;
    private unloaded = false;

    /**
     * Creates an instance of the adapter class.
     *
     * @param options The adapter options
     */
    public constructor(options: Partial<utils.AdapterOptions> = {}) {
        super({
            ...options,
            name: 'google-drive',
        });
        this.on('ready', this.onReady.bind(this));
        this.on('message', this.onMessage.bind(this));
        this.on('unload', this.onUnload.bind(this));
        this.drive = new DriveUtils(this.config, this.log, this.fileStorage());
    }

    /** Access to the ioBroker file storage for storage "iobroker" of download, export and upload. */
    private fileStorage(): FileStorage {
        return {
            writeFile: async (metaId, filePath, data) => {
                await this.writeFileAsync(metaId, filePath, data);
            },
            readFile: async (metaId, filePath) => {
                const res = await this.readFileAsync(metaId, filePath);
                return Buffer.isBuffer(res.file) ? res.file : Buffer.from(res.file);
            },
        };
    }

    /**
     * Is called when databases are connected and adapter received configuration.
     */
    private async onReady(): Promise<void> {
        this.drive = new DriveUtils(this.config, this.log, this.fileStorage());
        await this.setState('info.connection', false, true);
        this.watchTargets = buildWatchTargets(this.config, this.log);
        await this.syncWatchObjects(this.watchTargets);

        if (!this.config.privateKey || !this.config.serviceAccountEmail) {
            this.log.warn('Google-drive adapter not configured: service account email and private key are required');
            return;
        }
        await this.connect();
    }

    /**
     * Checks the credentials with Google and updates info.connection. On success the folder watch starts (once); on
     * failure the check is repeated later.
     *
     * @param attempt number of failed attempts before this one
     */
    private async connect(attempt = 0): Promise<void> {
        if (this.checking || this.reconnectTimer) {
            return;
        }
        this.checking = true;
        let failure: string | undefined;
        try {
            await this.drive.checkConnection();
        } catch (error) {
            failure = error instanceof Error ? error.message : String(error);
        } finally {
            this.checking = false;
        }
        if (this.unloaded) {
            return;
        }
        if (failure !== undefined) {
            const delay = Math.min(RECONNECT_MIN_MS * 2 ** attempt, RECONNECT_MAX_MS);
            // Only the first failure is an error in the log, otherwise a long outage would flood it.
            this.log[attempt === 0 ? 'error' : 'debug'](failure);
            this.log.debug(`Next connection attempt in ${delay / 1000} seconds`);
            this.reconnectTimer = this.setTimeout(() => {
                this.reconnectTimer = undefined;
                this.runInBackground(this.connect(attempt + 1));
            }, delay);
            await this.setConnected(false);
            return;
        }
        await this.setConnected(true);
        await this.startWatching();
    }

    /**
     * Writes info.connection when it changed.
     *
     * @param connected true when Google accepted the credentials
     */
    private async setConnected(connected: boolean): Promise<void> {
        if (this.googleConnected === connected) {
            return;
        }
        this.googleConnected = connected;
        await this.setState('info.connection', connected, true);
        if (connected) {
            this.log.info(
                `Connected to Google Drive as ${this.config.serviceAccountEmail}${this.config.readOnly ? ' (read only)' : ''}`,
            );
        }
    }

    /** Starts the folder watch unless it already runs or no folder is watched. */
    private async startWatching(): Promise<void> {
        if (this.watcher || this.watchTargets.length === 0) {
            return;
        }
        this.watcher = new FolderWatcher(this.drive, this.log, this.watchTargets, (id, value) =>
            this.setState(id, value, true),
        );
        const interval = pollIntervalMs(this.config.pollInterval);
        this.log.info(`Watching ${this.watchTargets.length} folder(s) every ${interval / 60_000} minute(s)`);
        await this.pollFolders(interval);
    }

    /**
     * Polls the watched folders and schedules the next poll after this one has finished.
     *
     * @param interval poll interval in milliseconds
     */
    private async pollFolders(interval: number): Promise<void> {
        const ok = await this.watcher?.poll();
        if (this.unloaded) {
            return;
        }
        this.pollTimer = this.setTimeout(() => this.runInBackground(this.pollFolders(interval)), interval);
        if (ok === false) {
            // The cause can be a single folder or the whole connection; only the latter changes info.connection.
            await this.connect();
        }
    }

    /**
     * Logs the error of a promise nobody waits for.
     *
     * @param promise the running operation
     */
    private runInBackground(promise: Promise<void>): void {
        promise.catch(error => this.log.error(error instanceof Error ? error.message : String(error)));
    }

    /**
     * Creates the channel and states folders.<key>.* for every watched folder and deletes those of folders that are
     * no longer watched. States with custom settings (e.g. history) are kept, because the settings would be lost.
     *
     * @param targets watched folders
     */
    private async syncWatchObjects(targets: WatchTarget[]): Promise<void> {
        for (const target of targets) {
            const prefix = `folders.${target.key}`;
            await this.extendObject(prefix, {
                type: 'channel',
                common: { name: target.alias || target.folderId },
                native: { folderId: target.folderId },
            });
            await this.extendObject(`${prefix}.fileCount`, {
                type: 'state',
                common: {
                    name: 'Number of files and folders in the folder',
                    type: 'number',
                    role: 'value',
                    read: true,
                    write: false,
                },
                native: {},
            });
            await this.extendObject(`${prefix}.lastChange`, {
                type: 'state',
                common: {
                    name: 'Time of the last detected change in the folder',
                    type: 'number',
                    role: 'date',
                    read: true,
                    write: false,
                },
                native: {},
            });
            await this.extendObject(`${prefix}.newFiles`, {
                type: 'state',
                common: {
                    name: 'Files added at the last detected change (JSON array of file objects)',
                    type: 'string',
                    role: 'json',
                    read: true,
                    write: false,
                    def: '[]',
                },
                native: {},
            });
        }
        const keep = new Set(targets.map(t => `${this.namespace}.folders.${t.key}`));
        const objects = await this.getAdapterObjectsAsync();
        const channelOf = (id: string): string => id.split('.').slice(0, 4).join('.');
        const obsolete = Object.keys(objects).filter(
            id => id.startsWith(`${this.namespace}.folders.`) && !keep.has(channelOf(id)),
        );
        const withCustom = obsolete.filter(id => {
            const custom = (objects[id]?.common as ioBroker.StateCommon | undefined)?.custom;
            return !!custom && Object.keys(custom).length > 0;
        });
        const keepChannels = new Set(withCustom.map(channelOf));
        for (const id of obsolete) {
            if (withCustom.includes(id)) {
                this.log.warn(
                    `${id} is no longer updated, but was not deleted because it has custom settings (e.g. history)`,
                );
            } else if (!keepChannels.has(id)) {
                await this.delObjectAsync(id);
            }
        }
    }

    /**
     * Is called when adapter shuts down - callback has to be called under any circumstances!
     *
     * @param callback Callback so the adapter can shut down
     */
    private onUnload(callback: () => void): void {
        this.unloaded = true;
        try {
            if (this.pollTimer) {
                this.clearTimeout(this.pollTimer);
                this.pollTimer = undefined;
            }
            if (this.reconnectTimer) {
                this.clearTimeout(this.reconnectTimer);
                this.reconnectTimer = undefined;
            }
            callback();
        } catch (e) {
            this.log.error(`Error during unload: ${JSON.stringify(e)}`);
            callback();
        }
    }

    /**
     * Some message was sent to this instance over message box.
     * Using this method requires "common.messagebox" property to be set to true in io-package.json
     *
     * @param obj The message object
     */
    private onMessage(obj: ioBroker.Message): void {
        if (typeof obj !== 'object' || !obj) {
            return;
        }
        this.log.debug(`Received message: ${obj.command}`);
        if (obj.command === 'help') {
            // Description of all commands for AI agents; works without configuration and without a message object.
            if (obj.callback) {
                this.sendTo(obj.from, obj.command, { help: HELP, commands: COMMANDS }, obj.callback);
            }
            return;
        }
        const reply = (response: any): void => {
            if (obj.callback) {
                this.sendTo(obj.from, obj.command, response, obj.callback);
            }
        };
        // hasOwn, not "in": names such as "constructor" are inherited by every object
        if (!obj.command || !Object.hasOwn(COMMAND_REGISTRY, obj.command)) {
            this.log.warn(`unknown command: ${obj.command}`);
            reply({ error: `Unknown command: ${obj.command}` });
            return;
        }
        const command = obj.command as keyof typeof COMMAND_REGISTRY;
        const entry = COMMAND_REGISTRY[command];
        this.log.debug(entry.logMessage);
        if (entry.write && this.config.readOnly) {
            this.log.warn(`Command ${command} rejected: the instance is set to read only`);
            reply({ error: `${command} is not allowed: the instance is set to read only` });
            return;
        }
        const message = { ...obj, message: obj.message ?? {} };
        entry
            .handler(this.drive, this.log, message)
            .then((result: any) => reply(result))
            .catch((error: Error) => {
                this.log.error(`Cannot ${obj.command}: ${error}`);
                reply({ error: error.message });
                if (this.googleConnected) {
                    // Find out whether only this command failed or the connection is gone.
                    this.runInBackground(this.connect());
                }
            });
    }
}

export { GoogleDrive };

if (require.main !== module) {
    module.exports = (options: Partial<utils.AdapterOptions> | undefined) => new GoogleDrive(options);
    module.exports.GoogleDrive = GoogleDrive;
} else {
    (() => new GoogleDrive())();
}
