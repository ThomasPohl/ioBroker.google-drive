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
var transferHandlers_exports = {};
__export(transferHandlers_exports, {
  handleDownload: () => handleDownload,
  handleExport: () => handleExport,
  handleUpload: () => handleUpload,
  parseStorage: () => parseStorage
});
module.exports = __toCommonJS(transferHandlers_exports);
var import_node_fs = __toESM(require("node:fs"));
var import_drive = require("../drive");
var import_validation = require("../validation");
function parseStorage(value) {
  if (value === void 0 || value === null || value === "") {
    return "host";
  }
  const storage = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (!import_drive.STORAGE_KINDS.includes(storage)) {
    throw new Error(`Invalid parameter storage: ${JSON.stringify(value)}. Supported: ${import_drive.STORAGE_KINDS.join(", ")}`);
  }
  return storage;
}
function rejectWith(log, error) {
  const err = error instanceof Error ? error : new Error(String(error));
  log.error(err.message);
  return Promise.reject(err);
}
function handleDownload(drive, log, message) {
  var _a;
  const data = (_a = message.message) != null ? _a : {};
  if (!data.fileId || !data.target) {
    log.error("Missing parameters for download: 'fileId', 'target'");
    return Promise.reject(new Error("Missing parameters for download"));
  }
  let storage;
  try {
    storage = parseStorage(data.storage);
  } catch (error) {
    return rejectWith(log, error);
  }
  return drive.download(String(data.fileId), String(data.target), storage);
}
function handleExport(drive, log, message) {
  var _a;
  const data = (_a = message.message) != null ? _a : {};
  if (!data.fileId || !data.format || !data.target) {
    log.error("Missing parameters for export: 'fileId', 'format', 'target'");
    return Promise.reject(new Error("Missing parameters for export"));
  }
  let storage;
  try {
    storage = parseStorage(data.storage);
  } catch (error) {
    return rejectWith(log, error);
  }
  return drive.exportFile(String(data.fileId), String(data.format), String(data.target), storage);
}
function handleUpload(drive, log, message) {
  var _a, _b, _c;
  const data = (_a = message.message) != null ? _a : {};
  const source = data.source;
  if (!source) {
    log.error("Missing parameter for upload: 'source'");
    return Promise.reject(new Error("Missing parameters for upload"));
  }
  let storage;
  try {
    storage = parseStorage(data.storage);
  } catch (error) {
    return rejectWith(log, error);
  }
  if (storage === "host") {
    let isFile = false;
    try {
      isFile = import_node_fs.default.statSync(source).isFile();
    } catch {
      isFile = false;
    }
    if (!isFile) {
      log.error(`Source file for upload not found or not a regular file: ${source}`);
      return Promise.reject(new Error(`Source file for upload not found: ${source}`));
    }
  }
  return drive.upload(String(source), {
    name: (_b = (0, import_validation.preferValue)(data.name, data.target)) != null ? _b : void 0,
    folder: (_c = (0, import_validation.preferValue)(data.folder, data.parentFolder)) != null ? _c : void 0,
    alias: data.alias,
    mimeType: data.mimeType,
    overwrite: data.overwrite === true,
    storage
  });
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  handleDownload,
  handleExport,
  handleUpload,
  parseStorage
});
//# sourceMappingURL=transferHandlers.js.map
