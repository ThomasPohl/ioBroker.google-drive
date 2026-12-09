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
var fileHandlers_exports = {};
__export(fileHandlers_exports, {
  handleGetInfo: () => handleGetInfo,
  handleList: () => handleList,
  handleSearch: () => handleSearch
});
module.exports = __toCommonJS(fileHandlers_exports);
var import_validation = require("../validation");
const MAX_PAGE_SIZE = 1e3;
function handleList(drive, log, message) {
  var _a;
  const data = (_a = message.message) != null ? _a : {};
  try {
    const pageSize = (0, import_validation.optionalPositiveInt)(data.pageSize, "pageSize", MAX_PAGE_SIZE);
    return drive.list(data.folder, data.alias, {
      pageSize,
      pageToken: data.pageToken,
      includeTrashed: data.includeTrashed === true
    });
  } catch (error) {
    const err = error instanceof Error ? error : new Error(String(error));
    log.error(err.message);
    return Promise.reject(err);
  }
}
function handleSearch(drive, log, message) {
  var _a;
  const data = (_a = message.message) != null ? _a : {};
  const { name, mimeType, modifiedAfter, folder, alias, query } = data;
  if (!name && !mimeType && !modifiedAfter && !folder && !alias && !query) {
    log.error(
      "Missing parameters for search: at least one of 'name', 'mimeType', 'modifiedAfter', 'folder', 'alias', 'query'"
    );
    return Promise.reject(new Error("Missing parameters for search"));
  }
  try {
    const pageSize = (0, import_validation.optionalPositiveInt)(data.pageSize, "pageSize", MAX_PAGE_SIZE);
    return drive.search({
      name,
      mimeType,
      modifiedAfter,
      folder,
      alias,
      query,
      pageSize,
      pageToken: data.pageToken,
      includeTrashed: data.includeTrashed === true
    });
  } catch (error) {
    const err = error instanceof Error ? error : new Error(String(error));
    log.error(err.message);
    return Promise.reject(err);
  }
}
function handleGetInfo(drive, log, message) {
  var _a;
  const data = (_a = message.message) != null ? _a : {};
  if (!data.fileId) {
    log.error("Missing parameter for getInfo: 'fileId'");
    return Promise.reject(new Error("Missing parameters for getInfo"));
  }
  return drive.getInfo(String(data.fileId));
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  handleGetInfo,
  handleList,
  handleSearch
});
//# sourceMappingURL=fileHandlers.js.map
