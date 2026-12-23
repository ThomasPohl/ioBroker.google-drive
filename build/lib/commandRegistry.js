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
var commandRegistry_exports = {};
__export(commandRegistry_exports, {
  COMMAND_REGISTRY: () => COMMAND_REGISTRY
});
module.exports = __toCommonJS(commandRegistry_exports);
var import_messageHandlers = require("./messageHandlers");
const COMMAND_REGISTRY = {
  list: { handler: import_messageHandlers.handleList, logMessage: "list folder", write: false },
  search: { handler: import_messageHandlers.handleSearch, logMessage: "search files", write: false },
  getInfo: { handler: import_messageHandlers.handleGetInfo, logMessage: "get file info", write: false },
  download: { handler: import_messageHandlers.handleDownload, logMessage: "download file", write: false },
  export: { handler: import_messageHandlers.handleExport, logMessage: "export file", write: false },
  upload: { handler: import_messageHandlers.handleUpload, logMessage: "upload file", write: true },
  createFolder: { handler: import_messageHandlers.handleCreateFolder, logMessage: "create folder", write: true },
  rename: { handler: import_messageHandlers.handleRename, logMessage: "rename file", write: true },
  move: { handler: import_messageHandlers.handleMove, logMessage: "move file", write: true },
  copy: { handler: import_messageHandlers.handleCopy, logMessage: "copy file", write: true },
  trash: { handler: import_messageHandlers.handleTrash, logMessage: "trash file", write: true }
};
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  COMMAND_REGISTRY
});
//# sourceMappingURL=commandRegistry.js.map
