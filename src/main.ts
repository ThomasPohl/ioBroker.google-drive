import * as utils from '@iobroker/adapter-core';

import { DriveUtils } from './lib/drive';
import { COMMAND_REGISTRY } from './lib/commandRegistry';
import { COMMANDS, HELP } from './lib/help';

/**
 * The adapter class
 */
class GoogleDrive extends utils.Adapter {
    private drive: DriveUtils;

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
        this.drive = new DriveUtils(this.config, this.log);
    }

    /**
     * Is called when databases are connected and adapter received configuration.
     */
    private async onReady(): Promise<void> {
        this.drive = new DriveUtils(this.config, this.log);
        await this.setState('info.connection', false, true);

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
        }
    }

    /**
     * Is called when adapter shuts down - callback has to be called under any circumstances!
     *
     * @param callback Callback so the adapter can shut down
     */
    private onUnload(callback: () => void): void {
        try {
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
