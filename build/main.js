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
class GoogleDrive extends utils.Adapter {
  drive;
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
    this.drive = new import_drive.DriveUtils(this.config, this.log);
  }
  /**
   * Is called when databases are connected and adapter received configuration.
   */
  async onReady() {
    this.drive = new import_drive.DriveUtils(this.config, this.log);
    await this.setState("info.connection", false, true);
    if (!this.config.privateKey || !this.config.serviceAccountEmail) {
      this.log.warn("Google-drive adapter not configured: service account email and private key are required");
      return;
    }
    try {
      await this.drive.checkConnection();
      await this.setState("info.connection", true, true);
      this.log.info(
        `Connected to Google Drive as ${this.config.serviceAccountEmail}${this.config.readOnly ? " (read only)" : ""}`
      );
    } catch (error) {
      this.log.error(error.message);
    }
  }
  /**
   * Is called when adapter shuts down - callback has to be called under any circumstances!
   *
   * @param callback Callback so the adapter can shut down
   */
  onUnload(callback) {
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
  onMessage(obj) {
    var _a;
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
    if (!obj.command || !(obj.command in import_commandRegistry.COMMAND_REGISTRY)) {
      this.log.warn(`unknown command: ${obj.command}`);
      return;
    }
    const command = obj.command;
    const entry = import_commandRegistry.COMMAND_REGISTRY[command];
    this.log.debug(entry.logMessage);
    const reply = (response) => {
      if (obj.callback) {
        this.sendTo(obj.from, obj.command, response, obj.callback);
      }
    };
    if (entry.write && this.config.readOnly) {
      this.log.warn(`Command ${command} rejected: the instance is set to read only`);
      reply({ error: `${command} is not allowed: the instance is set to read only` });
      return;
    }
    const message = { ...obj, message: (_a = obj.message) != null ? _a : {} };
    entry.handler(this.drive, this.log, message).then((result) => reply(result)).catch((error) => {
      this.log.error(`Cannot ${obj.command}: ${error}`);
      reply({ error: error.message });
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
