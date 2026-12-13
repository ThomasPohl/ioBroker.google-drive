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
var messageHandlers_exports = {};
__export(messageHandlers_exports, {
  handleCopy: () => import_folderHandlers.handleCopy,
  handleCreateFolder: () => import_folderHandlers.handleCreateFolder,
  handleDownload: () => import_transferHandlers.handleDownload,
  handleExport: () => import_transferHandlers.handleExport,
  handleGetInfo: () => import_fileHandlers.handleGetInfo,
  handleList: () => import_fileHandlers.handleList,
  handleMove: () => import_folderHandlers.handleMove,
  handleRename: () => import_folderHandlers.handleRename,
  handleSearch: () => import_fileHandlers.handleSearch,
  handleTrash: () => import_folderHandlers.handleTrash,
  handleUpload: () => import_transferHandlers.handleUpload
});
module.exports = __toCommonJS(messageHandlers_exports);
var import_fileHandlers = require("./fileHandlers");
var import_transferHandlers = require("./transferHandlers");
var import_folderHandlers = require("./folderHandlers");
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  handleCopy,
  handleCreateFolder,
  handleDownload,
  handleExport,
  handleGetInfo,
  handleList,
  handleMove,
  handleRename,
  handleSearch,
  handleTrash,
  handleUpload
});
//# sourceMappingURL=index.js.map
