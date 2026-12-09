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
var drive_exports = {};
__export(drive_exports, {
  DriveUtils: () => DriveUtils,
  resolveExportFormat: () => resolveExportFormat,
  resolveTargetPath: () => resolveTargetPath
});
module.exports = __toCommonJS(drive_exports);
var import_node_fs = __toESM(require("node:fs"));
var import_node_path = __toESM(require("node:path"));
var import_promises = require("node:stream/promises");
var import_googleClient = require("./googleClient");
var import_errors = require("./errors");
var import_exportFormats = require("./exportFormats");
var import_validation = require("./validation");
const FILE_FIELDS = "id,name,mimeType,size,createdTime,modifiedTime,parents,webViewLink,md5Checksum,trashed,driveId";
const DEFAULT_PAGE_SIZE = 100;
class DriveUtils {
  /**
   * @param config adapter configuration with service account, read-only flag and folders
   * @param log adapter logger
   */
  constructor(config, log) {
    this.config = config;
    this.log = log;
    this.client = new import_googleClient.GoogleClient(config);
  }
  client;
  init() {
    return this.client.getDriveClient();
  }
  /**
   * Returns the folder ID for a command: an explicit folder (ID or URL) wins, then the alias, then the default folder.
   *
   * @param folder folder ID or URL from the message
   * @param alias configured folder alias
   */
  resolveFolderId(folder, alias) {
    var _a;
    if (folder) {
      return (0, import_validation.parseDriveId)(folder);
    }
    const folders = (_a = this.config.folders) != null ? _a : [];
    if (alias) {
      const entry = folders.find((f) => f.alias === alias);
      if (entry == null ? void 0 : entry.folderId) {
        return (0, import_validation.parseDriveId)(entry.folderId);
      }
      throw new Error(`No folder configured for alias ${alias}`);
    }
    const defaultFolder = folders.find((f) => f.isDefault);
    if (defaultFolder == null ? void 0 : defaultFolder.folderId) {
      return (0, import_validation.parseDriveId)(defaultFolder.folderId);
    }
    throw new Error("No folder given and no default folder configured");
  }
  /** Checks the credentials with about.get and returns the email address Google reports for them. */
  async checkConnection() {
    var _a, _b;
    try {
      const res = await this.init().about.get({ fields: "user(emailAddress)" });
      return (_b = (_a = res.data.user) == null ? void 0 : _a.emailAddress) != null ? _b : "";
    } catch (error) {
      throw (0, import_errors.wrapGoogleError)("Cannot connect to Google Drive", error);
    }
  }
  /**
   * Lists the direct children of a folder.
   *
   * @param folder folder ID or URL
   * @param alias configured folder alias, used when folder is empty
   * @param options paging and trashed files
   */
  async list(folder, alias, options = {}) {
    const folderId = this.resolveFolderId(folder, alias);
    const clauses = [`'${(0, import_validation.escapeQueryValue)(folderId)}' in parents`];
    if (!options.includeTrashed) {
      clauses.push("trashed = false");
    }
    return this.runQuery(clauses.join(" and "), options, "Error while listing folder");
  }
  /**
   * Searches files; without folder and alias everything the service account can see is searched.
   *
   * @param criteria search criteria, combined with and
   */
  async search(criteria) {
    const clauses = [];
    if (criteria.name) {
      clauses.push(`name contains '${(0, import_validation.escapeQueryValue)(criteria.name)}'`);
    }
    if (criteria.mimeType) {
      clauses.push(`mimeType = '${(0, import_validation.escapeQueryValue)(criteria.mimeType)}'`);
    }
    if (criteria.modifiedAfter) {
      const date = new Date(criteria.modifiedAfter);
      if (Number.isNaN(date.getTime())) {
        throw new Error(`Invalid parameter modifiedAfter: ${criteria.modifiedAfter}`);
      }
      clauses.push(`modifiedTime > '${date.toISOString()}'`);
    }
    if (criteria.folder || criteria.alias) {
      const folderId = this.resolveFolderId(criteria.folder, criteria.alias);
      clauses.push(`'${(0, import_validation.escapeQueryValue)(folderId)}' in parents`);
    }
    if (criteria.query) {
      clauses.push(`(${criteria.query})`);
    }
    if (!criteria.includeTrashed) {
      clauses.push("trashed = false");
    }
    return this.runQuery(clauses.join(" and "), criteria, "Error while searching files");
  }
  async runQuery(q, options, errorText) {
    var _a, _b;
    this.log.debug(`Drive query: ${q}`);
    try {
      const res = await this.init().files.list({
        q,
        pageSize: (_a = options.pageSize) != null ? _a : DEFAULT_PAGE_SIZE,
        pageToken: options.pageToken,
        fields: `nextPageToken,files(${FILE_FIELDS})`,
        orderBy: "folder,name",
        supportsAllDrives: true,
        includeItemsFromAllDrives: true
      });
      const result = { files: ((_b = res.data.files) != null ? _b : []).map(toFileInfo) };
      if (res.data.nextPageToken) {
        result.nextPageToken = res.data.nextPageToken;
      }
      return result;
    } catch (error) {
      throw (0, import_errors.wrapGoogleError)(errorText, error);
    }
  }
  /**
   * Reads the metadata of a file or folder.
   *
   * @param fileId file ID or URL
   */
  async getInfo(fileId) {
    try {
      const res = await this.init().files.get({
        fileId: (0, import_validation.parseDriveId)(fileId),
        fields: FILE_FIELDS,
        supportsAllDrives: true
      });
      return toFileInfo(res.data);
    } catch (error) {
      throw (0, import_errors.wrapGoogleError)("Error while reading file info", error);
    }
  }
  /**
   * Downloads a binary file (not a Google Docs/Sheets/Slides file) to the ioBroker host.
   *
   * @param fileId file ID or URL
   * @param target file path, or a directory (existing, or ending with a slash) to keep the Drive file name
   */
  async download(fileId, target) {
    const info = await this.getInfo(fileId);
    if (info.isFolder) {
      throw new Error(`${info.name} is a folder and cannot be downloaded`);
    }
    if (info.mimeType.startsWith(import_exportFormats.GOOGLE_APPS_MIME_PREFIX)) {
      throw new Error(`${info.name} is a Google ${googleAppsType(info.mimeType)} file; use export instead`);
    }
    const filePath = resolveTargetPath(target, (0, import_validation.sanitizeFileName)(info.name));
    try {
      const res = await this.init().files.get(
        { fileId: info.id, alt: "media", supportsAllDrives: true },
        { responseType: "stream" }
      );
      const size = await writeStream(res.data, filePath);
      this.log.debug(`Downloaded ${info.name} to ${filePath}`);
      return { id: info.id, name: info.name, mimeType: info.mimeType, path: filePath, size };
    } catch (error) {
      throw (0, import_errors.wrapGoogleError)("Error while downloading file", error);
    }
  }
  /**
   * Exports a Google Docs, Sheets, Slides or Drawings file in the given format to the ioBroker host.
   *
   * @param fileId file ID or URL
   * @param format key of EXPORT_FORMATS, e.g. pdf, or a MIME type
   * @param target file path, or a directory (existing, or ending with a slash)
   */
  async exportFile(fileId, format, target) {
    const exportFormat = resolveExportFormat(format);
    const info = await this.getInfo(fileId);
    if (!info.mimeType.startsWith(import_exportFormats.GOOGLE_APPS_MIME_PREFIX) || info.isFolder) {
      throw new Error(`${info.name} is not a Google Docs, Sheets, Slides or Drawings file; use download instead`);
    }
    const fileName = (0, import_validation.sanitizeFileName)(
      exportFormat.extension ? `${info.name}.${exportFormat.extension}` : info.name
    );
    const filePath = resolveTargetPath(target, fileName);
    try {
      const res = await this.init().files.export(
        { fileId: info.id, mimeType: exportFormat.mimeType },
        { responseType: "stream" }
      );
      const size = await writeStream(res.data, filePath);
      this.log.debug(`Exported ${info.name} as ${exportFormat.mimeType} to ${filePath}`);
      return { id: info.id, name: info.name, mimeType: exportFormat.mimeType, path: filePath, size };
    } catch (error) {
      throw (0, import_errors.wrapGoogleError)("Error while exporting file", error);
    }
  }
  /**
   * Uploads a file of the ioBroker host into a Drive folder.
   *
   * @param source path of the file on the ioBroker host
   * @param options target name, folder or alias, MIME type and overwrite
   */
  async upload(source, options = {}) {
    var _a, _b, _c;
    const folderId = this.resolveFolderId(options.folder, options.alias);
    const name = options.name || import_node_path.default.basename(source);
    const mimeType = options.mimeType || "application/octet-stream";
    const drive = this.init();
    let body;
    try {
      let existingId;
      if (options.overwrite) {
        const existing = await drive.files.list({
          q: `'${(0, import_validation.escapeQueryValue)(folderId)}' in parents and name = '${(0, import_validation.escapeQueryValue)(name)}' and trashed = false`,
          fields: "files(id)",
          pageSize: 1,
          supportsAllDrives: true,
          includeItemsFromAllDrives: true
        });
        existingId = (_c = (_b = (_a = existing.data.files) == null ? void 0 : _a[0]) == null ? void 0 : _b.id) != null ? _c : void 0;
      }
      body = import_node_fs.default.createReadStream(source);
      const media = { mimeType, body };
      if (existingId) {
        const res2 = await drive.files.update({
          fileId: existingId,
          media,
          fields: "id,name,webViewLink",
          supportsAllDrives: true
        });
        this.log.debug(`Overwrote ${name} in folder ${folderId}`);
        return toUploadResult(res2.data, name, true);
      }
      const res = await drive.files.create({
        requestBody: { name, parents: [folderId] },
        media,
        fields: "id,name,webViewLink",
        supportsAllDrives: true
      });
      this.log.debug(`Uploaded ${name} to folder ${folderId}`);
      return toUploadResult(res.data, name, false);
    } catch (error) {
      body == null ? void 0 : body.destroy();
      throw (0, import_errors.wrapGoogleError)("Error while uploading file", error);
    }
  }
}
function toFileInfo(file) {
  var _a, _b, _c;
  const mimeType = (_a = file.mimeType) != null ? _a : "";
  const info = {
    id: (_b = file.id) != null ? _b : "",
    name: (_c = file.name) != null ? _c : "",
    mimeType,
    isFolder: mimeType === import_exportFormats.FOLDER_MIME_TYPE
  };
  if (file.size !== void 0 && file.size !== null) {
    info.size = Number(file.size);
  }
  if (file.createdTime) {
    info.createdTime = file.createdTime;
  }
  if (file.modifiedTime) {
    info.modifiedTime = file.modifiedTime;
  }
  if (file.parents) {
    info.parents = file.parents;
  }
  if (file.webViewLink) {
    info.webViewLink = file.webViewLink;
  }
  if (file.md5Checksum) {
    info.md5Checksum = file.md5Checksum;
  }
  if (typeof file.trashed === "boolean") {
    info.trashed = file.trashed;
  }
  if (file.driveId) {
    info.driveId = file.driveId;
  }
  return info;
}
function toUploadResult(file, name, updated) {
  var _a, _b;
  const result = { id: (_a = file.id) != null ? _a : "", name: (_b = file.name) != null ? _b : name, updated };
  if (file.webViewLink) {
    result.webViewLink = file.webViewLink;
  }
  return result;
}
function googleAppsType(mimeType) {
  var _a;
  const type = mimeType.substring(import_exportFormats.GOOGLE_APPS_MIME_PREFIX.length);
  return (_a = { document: "Docs", spreadsheet: "Sheets", presentation: "Slides", drawing: "Drawings" }[type]) != null ? _a : type;
}
function resolveExportFormat(format) {
  const key = format.trim().toLowerCase().replace(/^\./, "");
  const known = import_exportFormats.EXPORT_FORMATS[key === "jpeg" ? "jpg" : key];
  if (known) {
    return known;
  }
  if (key.includes("/")) {
    const byMime = Object.values(import_exportFormats.EXPORT_FORMATS).find((f) => f.mimeType === key);
    return byMime != null ? byMime : { mimeType: format.trim(), extension: "" };
  }
  throw new Error(`Unknown export format ${format}. Supported: ${Object.keys(import_exportFormats.EXPORT_FORMATS).join(", ")}`);
}
function resolveTargetPath(target, fileName) {
  let filePath = target;
  const endsWithSeparator = /[\\/]$/.test(target);
  let isDirectory = endsWithSeparator;
  if (!isDirectory) {
    try {
      isDirectory = import_node_fs.default.statSync(target).isDirectory();
    } catch {
      isDirectory = false;
    }
  }
  if (isDirectory) {
    filePath = import_node_path.default.join(target, fileName);
  }
  import_node_fs.default.mkdirSync(import_node_path.default.dirname(filePath), { recursive: true });
  return filePath;
}
async function writeStream(stream, filePath) {
  const tmpPath = `${filePath}.part`;
  try {
    await (0, import_promises.pipeline)(stream, import_node_fs.default.createWriteStream(tmpPath));
    import_node_fs.default.renameSync(tmpPath, filePath);
  } catch (error) {
    import_node_fs.default.rmSync(tmpPath, { force: true });
    throw error;
  }
  return import_node_fs.default.statSync(filePath).size;
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  DriveUtils,
  resolveExportFormat,
  resolveTargetPath
});
//# sourceMappingURL=drive.js.map
