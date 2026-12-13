"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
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
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);
var folderHandlers_exports = {};
__export(folderHandlers_exports, {
  handleCopy: () => handleCopy,
  handleCreateFolder: () => handleCreateFolder,
  handleMove: () => handleMove,
  handleRename: () => handleRename,
  handleTrash: () => handleTrash
});
module.exports = __toCommonJS(folderHandlers_exports);
function payload(message) {
  var _a;
  return (_a = message.message) != null ? _a : {};
}
function missing(log, command, fields) {
  log.error(`Missing parameters for ${command}: ${fields.map((f) => `'${f}'`).join(", ")}`);
  return Promise.reject(new Error(`Missing parameters for ${command}`));
}
function handleCreateFolder(drive, log, message) {
  const data = payload(message);
  if (!data.name) {
    return missing(log, "createFolder", ["name"]);
  }
  return drive.createFolder(String(data.name), data.folder, data.alias);
}
function handleRename(drive, log, message) {
  const data = payload(message);
  if (!data.fileId || !data.name) {
    return missing(log, "rename", ["fileId", "name"]);
  }
  return drive.rename(String(data.fileId), String(data.name));
}
function handleMove(drive, log, message) {
  const data = payload(message);
  if (!data.fileId) {
    return missing(log, "move", ["fileId"]);
  }
  if (!data.folder && !data.alias) {
    return missing(log, "move", ["folder", "alias"]);
  }
  return drive.move(String(data.fileId), data.folder, data.alias);
}
function handleCopy(drive, log, message) {
  const data = payload(message);
  if (!data.fileId) {
    return missing(log, "copy", ["fileId"]);
  }
  return drive.copy(String(data.fileId), {
    name: data.name ? String(data.name) : void 0,
    folder: data.folder || void 0,
    alias: data.alias || void 0
  });
}
function handleTrash(drive, log, message) {
  const data = payload(message);
  if (!data.fileId) {
    return missing(log, "trash", ["fileId"]);
  }
  return drive.trash(String(data.fileId));
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  handleCopy,
  handleCreateFolder,
  handleMove,
  handleRename,
  handleTrash
});
//# sourceMappingURL=folderHandlers.js.map
