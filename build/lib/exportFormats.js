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
var exportFormats_exports = {};
__export(exportFormats_exports, {
  EXPORT_FORMATS: () => EXPORT_FORMATS,
  FOLDER_MIME_TYPE: () => FOLDER_MIME_TYPE,
  GOOGLE_APPS_MIME_PREFIX: () => GOOGLE_APPS_MIME_PREFIX
});
module.exports = __toCommonJS(exportFormats_exports);
const EXPORT_FORMATS = {
  pdf: { mimeType: "application/pdf", extension: "pdf" },
  docx: {
    mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    extension: "docx"
  },
  odt: { mimeType: "application/vnd.oasis.opendocument.text", extension: "odt" },
  rtf: { mimeType: "application/rtf", extension: "rtf" },
  txt: { mimeType: "text/plain", extension: "txt" },
  html: { mimeType: "text/html", extension: "html" },
  zip: { mimeType: "application/zip", extension: "zip" },
  epub: { mimeType: "application/epub+zip", extension: "epub" },
  md: { mimeType: "text/markdown", extension: "md" },
  xlsx: { mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", extension: "xlsx" },
  ods: { mimeType: "application/x-vnd.oasis.opendocument.spreadsheet", extension: "ods" },
  csv: { mimeType: "text/csv", extension: "csv" },
  tsv: { mimeType: "text/tab-separated-values", extension: "tsv" },
  pptx: {
    mimeType: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    extension: "pptx"
  },
  odp: { mimeType: "application/vnd.oasis.opendocument.presentation", extension: "odp" },
  jpg: { mimeType: "image/jpeg", extension: "jpg" },
  png: { mimeType: "image/png", extension: "png" },
  svg: { mimeType: "image/svg+xml", extension: "svg" },
  json: { mimeType: "application/vnd.google-apps.script+json", extension: "json" }
};
const GOOGLE_APPS_MIME_PREFIX = "application/vnd.google-apps.";
const FOLDER_MIME_TYPE = "application/vnd.google-apps.folder";
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  EXPORT_FORMATS,
  FOLDER_MIME_TYPE,
  GOOGLE_APPS_MIME_PREFIX
});
//# sourceMappingURL=exportFormats.js.map
