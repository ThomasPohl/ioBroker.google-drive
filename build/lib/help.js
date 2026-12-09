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
var help_exports = {};
__export(help_exports, {
  COMMANDS: () => COMMANDS,
  HELP: () => HELP
});
module.exports = __toCommonJS(help_exports);
var import_commandRegistry = require("./commandRegistry");
const COMMANDS = [
  { command: "help", write: false },
  ...Object.entries(import_commandRegistry.COMMAND_REGISTRY).map(([command, entry]) => ({ command, write: entry.write }))
];
const HELP = `ioBroker.google-drive: lists, searches, downloads, exports and uploads files in Google Drive with a
service account. The service account only sees files and folders that are shared with its email address. The instance
settings list folders, each with an alias; one can be the default.

General (sendTo google-drive.0):
- Every command takes an object. fileId and folder accept an ID or a Drive URL that contains it.
- Folder selection: folder (ID or URL) wins; otherwise alias selects a configured folder; otherwise the default folder
  is used. An unknown alias is an error.
- Paths (target, source) are paths on the ioBroker host, e.g. "/opt/iobroker/iobroker-data/files/report.pdf". A target
  that is an existing directory or ends with "/" keeps the Drive file name. Missing directories are created; an
  existing file is overwritten.
- Every error answers {error: "<reason>"}; check it first.
- A file object is {id, name, mimeType, isFolder, size?, createdTime?, modifiedTime?, parents?, webViewLink?,
  md5Checksum?, trashed?, driveId?}. Google Docs/Sheets/Slides files have no size.

Read commands (no change in Google Drive):
- list {folder?, alias?, pageSize?, pageToken?, includeTrashed?}: the direct children of the folder, folders first,
  then by name: {files: [file, ...], nextPageToken?}. pageSize 1 to 1000, default 100. Pass nextPageToken as
  pageToken for the next page.
- search {name?, mimeType?, modifiedAfter?, folder?, alias?, query?, pageSize?, pageToken?, includeTrashed?}: at least
  one criterion. name = part of the file name; mimeType exact, e.g. "application/pdf" or
  "application/vnd.google-apps.folder"; modifiedAfter = ISO date; folder/alias restrict to the direct children of that
  folder (without them, everything the service account can see is searched; the default folder is NOT used); query =
  raw Drive query syntax, combined with and. Same answer as list.
- getInfo {fileId}: the file object.
- download {fileId, target}: saves a binary file (PDF, image, CSV, ...) on the host. Answers {id, name, mimeType, path,
  size}. Google Docs/Sheets/Slides files cannot be downloaded: use export.
- export {fileId, format, target}: converts a Google Docs/Sheets/Slides/Drawings file and saves it on the host; a
  directory target gets "<name>.<format>". format: pdf, docx, odt, rtf, txt, html, zip, epub, md (Docs); xlsx, ods,
  csv, tsv, pdf, zip (Sheets; csv and tsv only the first sheet); pptx, odp, pdf, txt (Slides); pdf, jpg, png, svg
  (Drawings); or a MIME type. Max. 10 MB per export (Google limit). Answers like download.

Write commands (change Google Drive; rejected when the instance is set to read only):
- upload {source, name?, folder?, alias?, mimeType?, overwrite?}: uploads a file of the host. name defaults to the
  file name of source. overwrite: true replaces the content of an existing file with the same name in the folder;
  otherwise every call creates a new file. Answers {id, name, webViewLink?, updated}. A service account can only
  upload into a shared drive; "Service Accounts do not have storage quota" means the folder is in a personal My
  Drive. The google-spreadsheet names target (= name) and parentFolder (= folder) work too.

States (google-drive.0.*): info.connection (true when Google accepted the credentials at start).

How to talk to the user:
- Ask for the folder (or alias) when it is not clear; use list or search to find a fileId instead of guessing.
- upload with overwrite replaces file content without undo: do it only on the user's explicit request.
- On {error} tell the user the reason. "File not found" usually means the file or folder is not shared with the
  service account.`;
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  COMMANDS,
  HELP
});
//# sourceMappingURL=help.js.map
