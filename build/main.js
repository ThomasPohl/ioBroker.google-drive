"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);
var main_exports = {};
__export(main_exports, {
  GoogleDrive: () => GoogleDrive
});
module.exports = __toCommonJS(main_exports);
var utils = __toESM(require("@iobroker/adapter-core"));
var import_drive = require("./lib/drive");
var import_commandRegistry = require("./lib/commandRegistry");
var import_help = require("./lib/help");
var import_folderWatcher = require("./lib/folderWatcher");
const RECONNECT_MIN_MS = 6e4;
const RECONNECT_MAX_MS = 5 * 6e4;
class GoogleDrive extends utils.Adapter {
  drive;
  watcher;
  watchTargets = [];
  pollTimer;
  reconnectTimer;
  googleConnected = false;
  checking = false;
  unloaded = false;
  /**
   * Creates an instance of the adapter class.
   *
   * @param options The adapter options
   */
  constructor(options = {}) {
    super({
      ...options,
      name: "google-drive"
    });
    this.on("ready", this.onReady.bind(this));
    this.on("message", this.onMessage.bind(this));
    this.on("unload", this.onUnload.bind(this));
    this.drive = new import_drive.DriveUtils(this.config, this.log, this.fileStorage());
  }
  /** Access to the ioBroker file storage for storage "iobroker" of download, export and upload. */
  fileStorage() {
    return {
      writeFile: async (metaId, filePath, data) => {
        await this.writeFileAsync(metaId, filePath, data);
      },
      readFile: async (metaId, filePath) => {
        const res = await this.readFileAsync(metaId, filePath);
        return Buffer.isBuffer(res.file) ? res.file : Buffer.from(res.file);
      }
    };
  }
  /**
   * Is called when databases are connected and adapter received configuration.
   */
  async onReady() {
    this.drive = new import_drive.DriveUtils(this.config, this.log, this.fileStorage());
    await this.setState("info.connection", false, true);
    this.watchTargets = (0, import_folderWatcher.buildWatchTargets)(this.config, this.log);
    await this.syncWatchObjects(this.watchTargets);
    if (!this.config.privateKey || !this.config.serviceAccountEmail) {
      this.log.warn("Google-drive adapter not configured: service account email and private key are required");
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
  async connect(attempt = 0) {
    if (this.checking || this.reconnectTimer) {
      return;
    }
    this.checking = true;
    let failure;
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
    if (failure !== void 0) {
      const delay = Math.min(RECONNECT_MIN_MS * 2 ** attempt, RECONNECT_MAX_MS);
      this.log[attempt === 0 ? "error" : "debug"](failure);
      this.log.debug(`Next connection attempt in ${delay / 1e3} seconds`);
      this.reconnectTimer = this.setTimeout(() => {
        this.reconnectTimer = void 0;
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
  async setConnected(connected) {
    if (this.googleConnected === connected) {
      return;
    }
    this.googleConnected = connected;
    await this.setState("info.connection", connected, true);
    if (connected) {
      this.log.info(
        `Connected to Google Drive as ${this.config.serviceAccountEmail}${this.config.readOnly ? " (read only)" : ""}`
      );
    }
  }
  /** Starts the folder watch unless it already runs or no folder is watched. */
  async startWatching() {
    if (this.watcher || this.watchTargets.length === 0) {
      return;
    }
    this.watcher = new import_folderWatcher.FolderWatcher(
      this.drive,
      this.log,
      this.watchTargets,
      (id, value) => this.setState(id, value, true)
    );
    const interval = (0, import_folderWatcher.pollIntervalMs)(this.config.pollInterval);
    this.log.info(`Watching ${this.watchTargets.length} folder(s) every ${interval / 6e4} minute(s)`);
    await this.pollFolders(interval);
  }
  /**
   * Polls the watched folders and schedules the next poll after this one has finished.
   *
   * @param interval poll interval in milliseconds
   */
  async pollFolders(interval) {
    const ok = await this.watcher?.poll();
    if (this.unloaded) {
      return;
    }
    this.pollTimer = this.setTimeout(() => this.runInBackground(this.pollFolders(interval)), interval);
    if (ok === false) {
      await this.connect();
    }
  }
  /**
   * Logs the error of a promise nobody waits for.
   *
   * @param promise the running operation
   */
  runInBackground(promise) {
    promise.catch((error) => this.log.error(error instanceof Error ? error.message : String(error)));
  }
  /**
   * Creates the channel and states folders.<key>.* for every watched folder and deletes those of folders that are
   * no longer watched. States with custom settings (e.g. history) are kept, because the settings would be lost.
   *
   * @param targets watched folders
   */
  async syncWatchObjects(targets) {
    for (const target of targets) {
      const prefix = `folders.${target.key}`;
      await this.extendObject(prefix, {
        type: "channel",
        common: { name: target.alias || target.folderId },
        native: { folderId: target.folderId }
      });
      await this.extendObject(`${prefix}.fileCount`, {
        type: "state",
        common: {
          name: "Number of files and folders in the folder",
          type: "number",
          role: "value",
          read: true,
          write: false
        },
        native: {}
      });
      await this.extendObject(`${prefix}.lastChange`, {
        type: "state",
        common: {
          name: "Time of the last detected change in the folder",
          type: "number",
          role: "date",
          read: true,
          write: false
        },
        native: {}
      });
      await this.extendObject(`${prefix}.newFiles`, {
        type: "state",
        common: {
          name: "Files added at the last detected change (JSON array of file objects)",
          type: "string",
          role: "json",
          read: true,
          write: false,
          def: "[]"
        },
        native: {}
      });
    }
    const keep = new Set(targets.map((t) => `${this.namespace}.folders.${t.key}`));
    const objects = await this.getAdapterObjectsAsync();
    const channelOf = (id) => id.split(".").slice(0, 4).join(".");
    const obsolete = Object.keys(objects).filter(
      (id) => id.startsWith(`${this.namespace}.folders.`) && !keep.has(channelOf(id))
    );
    const withCustom = obsolete.filter((id) => {
      const custom = objects[id]?.common?.custom;
      return !!custom && Object.keys(custom).length > 0;
    });
    const keepChannels = new Set(withCustom.map(channelOf));
    for (const id of obsolete) {
      if (withCustom.includes(id)) {
        this.log.warn(
          `${id} is no longer updated, but was not deleted because it has custom settings (e.g. history)`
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
  onUnload(callback) {
    this.unloaded = true;
    try {
      if (this.pollTimer) {
        this.clearTimeout(this.pollTimer);
        this.pollTimer = void 0;
      }
      if (this.reconnectTimer) {
        this.clearTimeout(this.reconnectTimer);
        this.reconnectTimer = void 0;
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
  onMessage(obj) {
    if (typeof obj !== "object" || !obj) {
      return;
    }
    this.log.debug(`Received message: ${obj.command}`);
    if (obj.command === "help") {
      if (obj.callback) {
        this.sendTo(obj.from, obj.command, { help: import_help.HELP, commands: import_help.COMMANDS }, obj.callback);
      }
      return;
    }
    const reply = (response) => {
      if (obj.callback) {
        this.sendTo(obj.from, obj.command, response, obj.callback);
      }
    };
    if (!obj.command || !Object.hasOwn(import_commandRegistry.COMMAND_REGISTRY, obj.command)) {
      this.log.warn(`unknown command: ${obj.command}`);
      reply({ error: `Unknown command: ${obj.command}` });
      return;
    }
    const command = obj.command;
    const entry = import_commandRegistry.COMMAND_REGISTRY[command];
    this.log.debug(entry.logMessage);
    if (entry.write && this.config.readOnly) {
      this.log.warn(`Command ${command} rejected: the instance is set to read only`);
      reply({ error: `${command} is not allowed: the instance is set to read only` });
      return;
    }
    const message = { ...obj, message: obj.message ?? {} };
    entry.handler(this.drive, this.log, message).then((result) => reply(result)).catch((error) => {
      this.log.error(`Cannot ${obj.command}: ${error}`);
      reply({ error: error.message });
      if (this.googleConnected) {
        this.runInBackground(this.connect());
      }
    });
  }
}
if (require.main !== module) {
  module.exports = (options) => new GoogleDrive(options);
  module.exports.GoogleDrive = GoogleDrive;
} else {
  (() => new GoogleDrive())();
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  GoogleDrive
});
//# sourceMappingURL=main.js.map
