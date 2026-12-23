import * as utils from '@iobroker/adapter-core';

import { DriveUtils, type FileStorage } from './lib/drive';
import { COMMAND_REGISTRY } from './lib/commandRegistry';
import { COMMANDS, HELP } from './lib/help';
import { buildWatchTargets, FolderWatcher, pollIntervalMs, type WatchTarget } from './lib/folderWatcher';

/**
 * The adapter class
 */
class GoogleDrive extends utils.Adapter {
    private drive: DriveUtils;
    private watcher: FolderWatcher | undefined;
    private pollTimer: ioBroker.Timeout | undefined;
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
        const targets = buildWatchTargets(this.config, this.log);
        await this.syncWatchObjects(targets);

        if (!this.config.privateKey || !this.config.serviceAccountEmail) {
            this.log.warn('Google-drive adapter not configured: service account email and private key are required');
            return;
        }
        try {
            await this.drive.checkConnection();
            await this.setState('info.connection', true, true);
            this.log.info(
                `Connected to Google Drive as ${this.config.serviceAccountEmail}${this.config.readOnly ? ' (read only)' : ''}`,
            );
        } catch (error: any) {
            this.log.error(error.message);
            return;
        }
        if (targets.length > 0) {
            this.watcher = new FolderWatcher(this.drive, this.log, targets, (id, value) =>
                this.setState(id, value, true),
            );
            const interval = pollIntervalMs(this.config.pollInterval);
            this.log.info(`Watching ${targets.length} folder(s) every ${interval / 60_000} minute(s)`);
            await this.pollFolders(interval);
        }
    }

    /**
     * Polls the watched folders and schedules the next poll after this one has finished.
     *
     * @param interval poll interval in milliseconds
     */
    private async pollFolders(interval: number): Promise<void> {
        await this.watcher?.poll();
        if (this.unloaded) {
            return;
        }
        this.pollTimer = this.setTimeout(() => void this.pollFolders(interval), interval);
    }

    /**
     * Creates the channel and states folders.<key>.* for every watched folder and deletes those of folders that are
     * no longer watched.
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
        for (const id of Object.keys(objects)) {
            if (!id.startsWith(`${this.namespace}.folders.`)) {
                continue;
            }
            const channel = id.split('.').slice(0, 4).join('.');
            if (!keep.has(channel)) {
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
        if (!obj.command || !(obj.command in COMMAND_REGISTRY)) {
            this.log.warn(`unknown command: ${obj.command}`);
            return;
        }
        const command = obj.command as keyof typeof COMMAND_REGISTRY;
        const entry = COMMAND_REGISTRY[command];
        this.log.debug(entry.logMessage);
        const reply = (response: any): void => {
            if (obj.callback) {
                this.sendTo(obj.from, obj.command, response, obj.callback);
            }
        };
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
