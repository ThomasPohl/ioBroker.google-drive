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
  STORAGE_KINDS: () => STORAGE_KINDS,
  parseIoBrokerPath: () => parseIoBrokerPath,
  resolveExportFormat: () => resolveExportFormat,
  resolveIoBrokerTarget: () => resolveIoBrokerTarget,
  resolveTargetPath: () => resolveTargetPath
});
module.exports = __toCommonJS(drive_exports);
var import_node_fs = __toESM(require("node:fs"));
var import_node_path = __toESM(require("node:path"));
var import_promises = require("node:stream/promises");
var import_node_stream = require("node:stream");
var import_googleClient = require("./googleClient");
var import_errors = require("./errors");
var import_exportFormats = require("./exportFormats");
var import_validation = require("./validation");
const STORAGE_KINDS = ["host", "iobroker"];
const FILE_FIELDS = "id,name,mimeType,size,createdTime,modifiedTime,parents,webViewLink,md5Checksum,trashed,driveId";
const DEFAULT_PAGE_SIZE = 100;
class DriveUtils {
  /**
   * @param config adapter configuration with service account, read-only flag and folders
   * @param log adapter logger
   * @param fileStorage access to the ioBroker file storage, needed for storage "iobroker"
   */
  constructor(config, log, fileStorage) {
    this.config = config;
    this.log = log;
    this.fileStorage = fileStorage;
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
   * Downloads a binary file (not a Google Docs/Sheets/Slides file) to the ioBroker host or the ioBroker file storage.
   *
   * @param fileId file ID or URL
   * @param target file path, or a directory (existing, or ending with a slash) to keep the Drive file name
   * @param storage host (file system of the host) or iobroker (target is "<metaId>/<path>")
   */
  async download(fileId, target, storage = "host") {
    const info = await this.getInfo(fileId);
    if (info.isFolder) {
      throw new Error(`${info.name} is a folder and cannot be downloaded`);
    }
    if (info.mimeType.startsWith(import_exportFormats.GOOGLE_APPS_MIME_PREFIX)) {
      throw new Error(`${info.name} is a Google ${googleAppsType(info.mimeType)} file; use export instead`);
    }
    const writer = this.prepareTarget(target, (0, import_validation.sanitizeFileName)(info.name), storage);
    try {
      const res = await this.init().files.get(
        { fileId: info.id, alt: "media", supportsAllDrives: true },
        { responseType: "stream" }
      );
      const size = await writer.write(res.data);
      this.log.debug(`Downloaded ${info.name} to ${writer.path}`);
      return { id: info.id, name: info.name, mimeType: info.mimeType, path: writer.path, size, storage };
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
   * @param storage host (file system of the host) or iobroker (target is "<metaId>/<path>")
   */
  async exportFile(fileId, format, target, storage = "host") {
    const exportFormat = resolveExportFormat(format);
    const info = await this.getInfo(fileId);
    if (!info.mimeType.startsWith(import_exportFormats.GOOGLE_APPS_MIME_PREFIX) || info.isFolder) {
      throw new Error(`${info.name} is not a Google Docs, Sheets, Slides or Drawings file; use download instead`);
    }
    const fileName = (0, import_validation.sanitizeFileName)(
      exportFormat.extension ? `${info.name}.${exportFormat.extension}` : info.name
    );
    const writer = this.prepareTarget(target, fileName, storage);
    try {
      const res = await this.init().files.export(
        { fileId: info.id, mimeType: exportFormat.mimeType },
        { responseType: "stream" }
      );
      const size = await writer.write(res.data);
      this.log.debug(`Exported ${info.name} as ${exportFormat.mimeType} to ${writer.path}`);
      return {
        id: info.id,
        name: info.name,
        mimeType: exportFormat.mimeType,
        path: writer.path,
        size,
        storage
      };
    } catch (error) {
      throw (0, import_errors.wrapGoogleError)("Error while exporting file", error);
    }
  }
  /**
   * Uploads a file of the ioBroker host or the ioBroker file storage into a Drive folder.
   *
   * @param source path of the file on the ioBroker host, or "<metaId>/<path>" with storage iobroker
   * @param options target name, folder or alias, MIME type, overwrite and storage of source
   */
  async upload(source, options = {}) {
    var _a, _b, _c;
    const folderId = this.resolveFolderId(options.folder, options.alias);
    const name = options.name || import_node_path.default.posix.basename(source.replace(/\\/g, "/"));
    const mimeType = options.mimeType || "application/octet-stream";
    let content;
    if (options.storage === "iobroker") {
      const { metaId, filePath } = parseIoBrokerPath(source);
      if (!filePath) {
        throw new Error(`Invalid source ${source}: expected "<metaId>/<path>", e.g. "0_userdata.0/report.pdf"`);
      }
      try {
        content = await this.requireFileStorage().readFile(metaId, filePath);
      } catch (error) {
        throw (0, import_errors.wrapGoogleError)(`Cannot read ${source} from the ioBroker file storage`, error);
      }
    }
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
      body = content ? import_node_stream.Readable.from(content) : import_node_fs.default.createReadStream(source);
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
  /** Returns the page token for changes.list that marks "now"; used by the folder watcher. */
  async getStartPageToken() {
    try {
      const res = await this.init().changes.getStartPageToken({ supportsAllDrives: true });
      if (!res.data.startPageToken) {
        throw new Error("Google returned no start page token");
      }
      return res.data.startPageToken;
    } catch (error) {
      throw (0, import_errors.wrapGoogleError)("Error while reading the changes start page token", error);
    }
  }
  /**
   * Reads all changes since the page token, following all pages.
   *
   * @param pageToken token from getStartPageToken or the newStartPageToken of the previous call
   */
  async listChanges(pageToken) {
    var _a, _b, _c, _d;
    const changes = [];
    let token = pageToken;
    try {
      for (; ; ) {
        const res = await this.init().changes.list({
          pageToken: token,
          pageSize: 1e3,
          fields: "nextPageToken,newStartPageToken,changes(fileId,removed,file(parents))",
          includeRemoved: true,
          includeItemsFromAllDrives: true,
          supportsAllDrives: true
        });
        for (const change of (_a = res.data.changes) != null ? _a : []) {
          if (change.fileId) {
            changes.push({ fileId: change.fileId, parents: (_c = (_b = change.file) == null ? void 0 : _b.parents) != null ? _c : [] });
          }
        }
        if (res.data.nextPageToken) {
          token = res.data.nextPageToken;
          continue;
        }
        return { changes, newStartPageToken: (_d = res.data.newStartPageToken) != null ? _d : token };
      }
    } catch (error) {
      throw (0, import_errors.wrapGoogleError)("Error while reading changes", error);
    }
  }
  /**
   * Lists all direct children of a folder (all pages, without trashed files).
   *
   * @param folderId folder ID
   */
  async listAll(folderId) {
    const files = [];
    let pageToken;
    do {
      const page = await this.list(folderId, null, { pageSize: 1e3, pageToken });
      files.push(...page.files);
      pageToken = page.nextPageToken;
    } while (pageToken);
    return files;
  }
  requireFileStorage() {
    if (!this.fileStorage) {
      throw new Error("The ioBroker file storage is not available");
    }
    return this.fileStorage;
  }
  /**
   * Checks the target before the transfer starts and returns the final path and a function that writes the content.
   *
   * @param target target from the message
   * @param fileName file name used when target is a directory
   * @param storage host or iobroker
   */
  prepareTarget(target, fileName, storage) {
    if (storage === "iobroker") {
      const fileStorage = this.requireFileStorage();
      const { metaId, filePath: filePath2 } = resolveIoBrokerTarget(target, fileName);
      return {
        path: `${metaId}/${filePath2}`,
        write: async (stream) => {
          const data = await readAll(stream);
          await fileStorage.writeFile(metaId, filePath2, data);
          return data.length;
        }
      };
    }
    const filePath = resolveTargetPath(target, fileName);
    return { path: filePath, write: (stream) => writeStream(stream, filePath) };
  }
  /**
   * Creates a folder.
   *
   * @param name name of the new folder
   * @param folder parent folder ID or URL
   * @param alias configured alias of the parent folder, used when folder is empty
   */
  async createFolder(name, folder, alias) {
    const parentId = this.resolveFolderId(folder, alias);
    try {
      const res = await this.init().files.create({
        requestBody: { name, mimeType: import_exportFormats.FOLDER_MIME_TYPE, parents: [parentId] },
        fields: FILE_FIELDS,
        supportsAllDrives: true
      });
      this.log.debug(`Created folder ${name} in ${parentId}`);
      return toFileInfo(res.data);
    } catch (error) {
      throw (0, import_errors.wrapGoogleError)("Error while creating folder", error);
    }
  }
  /**
   * Renames a file or folder.
   *
   * @param fileId file ID or URL
   * @param name new name
   */
  async rename(fileId, name) {
    try {
      const res = await this.init().files.update({
        fileId: (0, import_validation.parseDriveId)(fileId),
        requestBody: { name },
        fields: FILE_FIELDS,
        supportsAllDrives: true
      });
      return toFileInfo(res.data);
    } catch (error) {
      throw (0, import_errors.wrapGoogleError)("Error while renaming file", error);
    }
  }
  /**
   * Moves a file or folder into another folder; it is removed from all its current parent folders.
   *
   * @param fileId file ID or URL
   * @param folder target folder ID or URL
   * @param alias configured alias of the target folder, used when folder is empty
   */
  async move(fileId, folder, alias) {
    var _a;
    const targetId = this.resolveFolderId(folder, alias);
    const id = (0, import_validation.parseDriveId)(fileId);
    const drive = this.init();
    try {
      const current = await drive.files.get({ fileId: id, fields: "parents", supportsAllDrives: true });
      const removeParents = ((_a = current.data.parents) != null ? _a : []).filter((p) => p !== targetId).join(",");
      const res = await drive.files.update({
        fileId: id,
        addParents: targetId,
        removeParents: removeParents || void 0,
        fields: FILE_FIELDS,
        supportsAllDrives: true
      });
      this.log.debug(`Moved ${id} to ${targetId}`);
      return toFileInfo(res.data);
    } catch (error) {
      throw (0, import_errors.wrapGoogleError)("Error while moving file", error);
    }
  }
  /**
   * Copies a file (folders cannot be copied by Google Drive).
   *
   * @param fileId file ID or URL
   * @param options name of the copy, target folder or alias; without folder and alias the copy stays next to the original
   */
  async copy(fileId, options = {}) {
    const requestBody = {};
    if (options.name) {
      requestBody.name = options.name;
    }
    if (options.folder || options.alias) {
      requestBody.parents = [this.resolveFolderId(options.folder, options.alias)];
    }
    try {
      const res = await this.init().files.copy({
        fileId: (0, import_validation.parseDriveId)(fileId),
        requestBody,
        fields: FILE_FIELDS,
        supportsAllDrives: true
      });
      return toFileInfo(res.data);
    } catch (error) {
      throw (0, import_errors.wrapGoogleError)("Error while copying file", error);
    }
  }
  /**
   * Moves a file or folder to the trash. Google deletes it for good after 30 days.
   *
   * @param fileId file ID or URL
   */
  async trash(fileId) {
    try {
      const res = await this.init().files.update({
        fileId: (0, import_validation.parseDriveId)(fileId),
        requestBody: { trashed: true },
        fields: FILE_FIELDS,
        supportsAllDrives: true
      });
      return toFileInfo(res.data);
    } catch (error) {
      throw (0, import_errors.wrapGoogleError)("Error while trashing file", error);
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
function parseIoBrokerPath(value) {
  const normalized = value.trim().replace(/\\/g, "/").replace(/^\/+/, "");
  const slash = normalized.indexOf("/");
  const metaId = slash === -1 ? normalized : normalized.substring(0, slash);
  const filePath = slash === -1 ? "" : normalized.substring(slash + 1);
  if (!metaId) {
    throw new Error(
      `Invalid ioBroker file path ${value}: expected "<metaId>/<path>", e.g. "0_userdata.0/report.pdf"`
    );
  }
  if (filePath.split("/").some((part) => part === "..")) {
    throw new Error(`Invalid ioBroker file path ${value}: ".." is not allowed`);
  }
  return { metaId, filePath };
}
function resolveIoBrokerTarget(target, fileName) {
  const { metaId, filePath } = parseIoBrokerPath(target);
  if (!filePath || filePath.endsWith("/")) {
    return { metaId, filePath: `${filePath}${fileName}` };
  }
  return { metaId, filePath };
}
async function readAll(stream) {
  const chunks = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  DriveUtils,
  STORAGE_KINDS,
  parseIoBrokerPath,
  resolveExportFormat,
  resolveIoBrokerTarget,
  resolveTargetPath
});
//# sourceMappingURL=drive.js.map
