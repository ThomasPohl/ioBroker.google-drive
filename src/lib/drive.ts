import fs from 'node:fs';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import type { drive_v3 } from '@googleapis/drive';
import { GoogleClient, TRANSFER_TIMEOUT_MS } from './googleClient';
import { wrapGoogleError } from './errors';
import { EXPORT_FORMATS, FOLDER_MIME_TYPE, GOOGLE_APPS_MIME_PREFIX } from './exportFormats';
import { escapeQueryValue, parseDriveId, sanitizeFileName } from './validation';

/** The file fields the adapter answers with */
export interface DriveFileInfo {
    id: string;
    name: string;
    mimeType: string;
    isFolder: boolean;
    size?: number;
    createdTime?: string;
    modifiedTime?: string;
    parents?: string[];
    webViewLink?: string;
    md5Checksum?: string;
    trashed?: boolean;
    driveId?: string;
}

export interface FileListResult {
    files: DriveFileInfo[];
    /** Pass as pageToken to get the next page; missing on the last page */
    nextPageToken?: string;
}

export interface ListOptions {
    pageSize?: number;
    pageToken?: string;
    includeTrashed?: boolean;
}

export interface SearchCriteria extends ListOptions {
    /** Part of the file name (name contains) */
    name?: string;
    mimeType?: string;
    /** ISO date, e.g. 2026-12-01 or 2026-12-01T08:00:00Z */
    modifiedAfter?: string;
    /** Folder ID or URL; only direct children are searched */
    folder?: string;
    alias?: string;
    /** Additional raw Drive query, combined with and */
    query?: string;
}

/** Where download and export write and upload reads: the file system of the host or the ioBroker file storage */
export type StorageKind = 'host' | 'iobroker';

export const STORAGE_KINDS: readonly StorageKind[] = ['host', 'iobroker'];

/** Access to the ioBroker file storage (adapter.writeFileAsync / readFileAsync) */
export interface FileStorage {
    writeFile(metaId: string, filePath: string, data: Buffer): Promise<void>;
    readFile(metaId: string, filePath: string): Promise<Buffer>;
}

export interface TransferResult {
    id: string;
    name: string;
    mimeType: string;
    /** host: path of the written file on the ioBroker host; iobroker: "<metaId>/<path>" in the ioBroker file storage */
    path: string;
    size: number;
    storage: StorageKind;
}

export interface UploadOptions {
    name?: string;
    folder?: string;
    alias?: string;
    mimeType?: string;
    /** true: replace the content of an existing file with the same name in the folder */
    overwrite?: boolean;
    /** where source is read from; default host */
    storage?: StorageKind;
}

/** One entry of changes.list: the changed file and its current parent folders (empty when removed) */
export interface DriveChange {
    fileId: string;
    parents: string[];
}

export interface ChangesResult {
    changes: DriveChange[];
    /** Token for the next call */
    newStartPageToken: string;
}

export interface CopyOptions {
    name?: string;
    folder?: string;
    alias?: string;
}

export interface UploadResult {
    id: string;
    name: string;
    webViewLink?: string;
    /** true when an existing file was overwritten */
    updated: boolean;
}

const FILE_FIELDS = 'id,name,mimeType,size,createdTime,modifiedTime,parents,webViewLink,md5Checksum,trashed,driveId';
const DEFAULT_PAGE_SIZE = 100;

/**
 * Google Drive operations. Resolves folder aliases and turns Google errors into readable errors;
 * contains no adapter dispatch.
 */
export class DriveUtils {
    private readonly client: GoogleClient;

    /**
     * @param config adapter configuration with service account, read-only flag and folders
     * @param log adapter logger
     * @param fileStorage access to the ioBroker file storage, needed for storage "iobroker"
     */
    public constructor(
        private readonly config: ioBroker.AdapterConfig,
        private readonly log: ioBroker.Log,
        private readonly fileStorage?: FileStorage,
    ) {
        this.client = new GoogleClient(config);
    }

    private init(): drive_v3.Drive {
        return this.client.getDriveClient();
    }

    /**
     * Returns the folder ID for a command: an explicit folder (ID or URL) wins, then the alias, then the default folder.
     *
     * @param folder folder ID or URL from the message
     * @param alias configured folder alias
     */
    public resolveFolderId(folder?: string | null, alias?: string | null): string {
        if (folder) {
            return parseDriveId(folder);
        }
        const folders = this.config.folders ?? [];
        if (alias) {
            const entry = folders.find(f => f.alias === alias);
            if (entry?.folderId) {
                return parseDriveId(entry.folderId);
            }
            throw new Error(`No folder configured for alias ${alias}`);
        }
        const defaultFolder = folders.find(f => f.isDefault);
        if (defaultFolder?.folderId) {
            return parseDriveId(defaultFolder.folderId);
        }
        throw new Error('No folder given and no default folder configured');
    }

    /** Checks the credentials with about.get and returns the email address Google reports for them. */
    public async checkConnection(): Promise<string> {
        try {
            const res = await this.init().about.get({ fields: 'user(emailAddress)' });
            return res.data.user?.emailAddress ?? '';
        } catch (error) {
            throw wrapGoogleError('Cannot connect to Google Drive', error);
        }
    }

    /**
     * Lists the direct children of a folder.
     *
     * @param folder folder ID or URL
     * @param alias configured folder alias, used when folder is empty
     * @param options paging and trashed files
     */
    public async list(
        folder?: string | null,
        alias?: string | null,
        options: ListOptions = {},
    ): Promise<FileListResult> {
        const folderId = this.resolveFolderId(folder, alias);
        const clauses = [`'${escapeQueryValue(folderId)}' in parents`];
        if (!options.includeTrashed) {
            clauses.push('trashed = false');
        }
        return this.runQuery(clauses.join(' and '), options, 'Error while listing folder');
    }

    /**
     * Searches files; without folder and alias everything the service account can see is searched.
     *
     * @param criteria search criteria, combined with and
     */
    public async search(criteria: SearchCriteria): Promise<FileListResult> {
        const clauses: string[] = [];
        if (criteria.name) {
            clauses.push(`name contains '${escapeQueryValue(criteria.name)}'`);
        }
        if (criteria.mimeType) {
            clauses.push(`mimeType = '${escapeQueryValue(criteria.mimeType)}'`);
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
            clauses.push(`'${escapeQueryValue(folderId)}' in parents`);
        }
        if (criteria.query) {
            clauses.push(`(${criteria.query})`);
        }
        if (!criteria.includeTrashed) {
            clauses.push('trashed = false');
        }
        return this.runQuery(clauses.join(' and '), criteria, 'Error while searching files');
    }

    private async runQuery(q: string, options: ListOptions, errorText: string): Promise<FileListResult> {
        this.log.debug(`Drive query: ${q}`);
        try {
            const res = await this.init().files.list({
                q,
                pageSize: options.pageSize ?? DEFAULT_PAGE_SIZE,
                pageToken: options.pageToken,
                fields: `nextPageToken,files(${FILE_FIELDS})`,
                orderBy: 'folder,name',
                supportsAllDrives: true,
                includeItemsFromAllDrives: true,
            });
            const result: FileListResult = { files: (res.data.files ?? []).map(toFileInfo) };
            if (res.data.nextPageToken) {
                result.nextPageToken = res.data.nextPageToken;
            }
            return result;
        } catch (error) {
            throw wrapGoogleError(errorText, error);
        }
    }

    /**
     * Reads the metadata of a file or folder.
     *
     * @param fileId file ID or URL
     */
    public async getInfo(fileId: string): Promise<DriveFileInfo> {
        try {
            const res = await this.init().files.get({
                fileId: parseDriveId(fileId),
                fields: FILE_FIELDS,
                supportsAllDrives: true,
            });
            return toFileInfo(res.data);
        } catch (error) {
            throw wrapGoogleError('Error while reading file info', error);
        }
    }

    /**
     * Downloads a binary file (not a Google Docs/Sheets/Slides file) to the ioBroker host or the ioBroker file storage.
     *
     * @param fileId file ID or URL
     * @param target file path, or a directory (existing, or ending with a slash) to keep the Drive file name
     * @param storage host (file system of the host) or iobroker (target is "<metaId>/<path>")
     */
    public async download(fileId: string, target: string, storage: StorageKind = 'host'): Promise<TransferResult> {
        const info = await this.getInfo(fileId);
        if (info.isFolder) {
            throw new Error(`${info.name} is a folder and cannot be downloaded`);
        }
        if (info.mimeType.startsWith(GOOGLE_APPS_MIME_PREFIX)) {
            throw new Error(`${info.name} is a Google ${googleAppsType(info.mimeType)} file; use export instead`);
        }
        const writer = this.prepareTarget(target, sanitizeFileName(info.name), storage);
        try {
            const res = await this.init().files.get(
                { fileId: info.id, alt: 'media', supportsAllDrives: true },
                { responseType: 'stream', timeout: TRANSFER_TIMEOUT_MS },
            );
            const size = await writer.write(res.data);
            this.log.debug(`Downloaded ${info.name} to ${writer.path}`);
            return { id: info.id, name: info.name, mimeType: info.mimeType, path: writer.path, size, storage };
        } catch (error) {
            throw wrapGoogleError('Error while downloading file', error);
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
    public async exportFile(
        fileId: string,
        format: string,
        target: string,
        storage: StorageKind = 'host',
    ): Promise<TransferResult> {
        const exportFormat = resolveExportFormat(format);
        const info = await this.getInfo(fileId);
        if (!info.mimeType.startsWith(GOOGLE_APPS_MIME_PREFIX) || info.isFolder) {
            throw new Error(`${info.name} is not a Google Docs, Sheets, Slides or Drawings file; use download instead`);
        }
        const fileName = sanitizeFileName(
            exportFormat.extension ? `${info.name}.${exportFormat.extension}` : info.name,
        );
        const writer = this.prepareTarget(target, fileName, storage);
        try {
            const res = await this.init().files.export(
                { fileId: info.id, mimeType: exportFormat.mimeType },
                { responseType: 'stream', timeout: TRANSFER_TIMEOUT_MS },
            );
            const size = await writer.write(res.data);
            this.log.debug(`Exported ${info.name} as ${exportFormat.mimeType} to ${writer.path}`);
            return {
                id: info.id,
                name: info.name,
                mimeType: exportFormat.mimeType,
                path: writer.path,
                size,
                storage,
            };
        } catch (error) {
            throw wrapGoogleError('Error while exporting file', error);
        }
    }

    /**
     * Uploads a file of the ioBroker host or the ioBroker file storage into a Drive folder.
     *
     * @param source path of the file on the ioBroker host, or "<metaId>/<path>" with storage iobroker
     * @param options target name, folder or alias, MIME type, overwrite and storage of source
     */
    public async upload(source: string, options: UploadOptions = {}): Promise<UploadResult> {
        const folderId = this.resolveFolderId(options.folder, options.alias);
        const name = options.name || path.posix.basename(source.replace(/\\/g, '/'));
        const mimeType = options.mimeType || 'application/octet-stream';
        let content: Buffer | undefined;
        if (options.storage === 'iobroker') {
            const { metaId, filePath } = parseIoBrokerPath(source);
            if (!filePath) {
                throw new Error(`Invalid source ${source}: expected "<metaId>/<path>", e.g. "0_userdata.0/report.pdf"`);
            }
            try {
                content = await this.requireFileStorage().readFile(metaId, filePath);
            } catch (error) {
                throw wrapGoogleError(`Cannot read ${source} from the ioBroker file storage`, error);
            }
        }
        const drive = this.init();
        let body: Readable | undefined;
        try {
            let existingId: string | undefined;
            if (options.overwrite) {
                const existing = await drive.files.list({
                    q: `'${escapeQueryValue(folderId)}' in parents and name = '${escapeQueryValue(name)}' and trashed = false`,
                    fields: 'files(id)',
                    pageSize: 1,
                    supportsAllDrives: true,
                    includeItemsFromAllDrives: true,
                });
                existingId = existing.data.files?.[0]?.id ?? undefined;
            }
            body = content ? Readable.from(content) : fs.createReadStream(source);
            const media = { mimeType, body };
            if (existingId) {
                const res = await drive.files.update(
                    {
                        fileId: existingId,
                        media,
                        fields: 'id,name,webViewLink',
                        supportsAllDrives: true,
                    },
                    { timeout: TRANSFER_TIMEOUT_MS },
                );
                this.log.debug(`Overwrote ${name} in folder ${folderId}`);
                return toUploadResult(res.data, name, true);
            }
            const res = await drive.files.create(
                {
                    requestBody: { name, parents: [folderId] },
                    media,
                    fields: 'id,name,webViewLink',
                    supportsAllDrives: true,
                },
                { timeout: TRANSFER_TIMEOUT_MS },
            );
            this.log.debug(`Uploaded ${name} to folder ${folderId}`);
            return toUploadResult(res.data, name, false);
        } catch (error) {
            body?.destroy();
            throw wrapGoogleError('Error while uploading file', error);
        }
    }

    /** Returns the page token for changes.list that marks "now"; used by the folder watcher. */
    public async getStartPageToken(): Promise<string> {
        try {
            const res = await this.init().changes.getStartPageToken({ supportsAllDrives: true });
            if (!res.data.startPageToken) {
                throw new Error('Google returned no start page token');
            }
            return res.data.startPageToken;
        } catch (error) {
            throw wrapGoogleError('Error while reading the changes start page token', error);
        }
    }

    /**
     * Reads all changes since the page token, following all pages.
     *
     * @param pageToken token from getStartPageToken or the newStartPageToken of the previous call
     */
    public async listChanges(pageToken: string): Promise<ChangesResult> {
        const changes: DriveChange[] = [];
        let token: string | undefined = pageToken;
        try {
            for (;;) {
                const res: { data: drive_v3.Schema$ChangeList } = await this.init().changes.list({
                    pageToken: token,
                    pageSize: 1000,
                    fields: 'nextPageToken,newStartPageToken,changes(fileId,removed,file(parents))',
                    includeRemoved: true,
                    includeItemsFromAllDrives: true,
                    supportsAllDrives: true,
                });
                for (const change of res.data.changes ?? []) {
                    if (change.fileId) {
                        changes.push({ fileId: change.fileId, parents: change.file?.parents ?? [] });
                    }
                }
                if (res.data.nextPageToken) {
                    token = res.data.nextPageToken;
                    continue;
                }
                return { changes, newStartPageToken: res.data.newStartPageToken ?? token };
            }
        } catch (error) {
            throw wrapGoogleError('Error while reading changes', error);
        }
    }

    /**
     * Lists all direct children of a folder (all pages, without trashed files).
     *
     * @param folderId folder ID
     */
    public async listAll(folderId: string): Promise<DriveFileInfo[]> {
        const files: DriveFileInfo[] = [];
        let pageToken: string | undefined;
        do {
            const page = await this.list(folderId, null, { pageSize: 1000, pageToken });
            files.push(...page.files);
            pageToken = page.nextPageToken;
        } while (pageToken);
        return files;
    }

    private requireFileStorage(): FileStorage {
        if (!this.fileStorage) {
            throw new Error('The ioBroker file storage is not available');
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
    private prepareTarget(
        target: string,
        fileName: string,
        storage: StorageKind,
    ): { path: string; write: (stream: Readable) => Promise<number> } {
        if (storage === 'iobroker') {
            const fileStorage = this.requireFileStorage();
            const { metaId, filePath } = resolveIoBrokerTarget(target, fileName);
            return {
                path: `${metaId}/${filePath}`,
                write: async stream => {
                    const data = await readAll(stream);
                    await fileStorage.writeFile(metaId, filePath, data);
                    return data.length;
                },
            };
        }
        const filePath = resolveTargetPath(target, fileName);
        return { path: filePath, write: stream => writeStream(stream, filePath) };
    }

    /**
     * Creates a folder.
     *
     * @param name name of the new folder
     * @param folder parent folder ID or URL
     * @param alias configured alias of the parent folder, used when folder is empty
     */
    public async createFolder(name: string, folder?: string | null, alias?: string | null): Promise<DriveFileInfo> {
        const parentId = this.resolveFolderId(folder, alias);
        try {
            const res = await this.init().files.create({
                requestBody: { name, mimeType: FOLDER_MIME_TYPE, parents: [parentId] },
                fields: FILE_FIELDS,
                supportsAllDrives: true,
            });
            this.log.debug(`Created folder ${name} in ${parentId}`);
            return toFileInfo(res.data);
        } catch (error) {
            throw wrapGoogleError('Error while creating folder', error);
        }
    }

    /**
     * Renames a file or folder.
     *
     * @param fileId file ID or URL
     * @param name new name
     */
    public async rename(fileId: string, name: string): Promise<DriveFileInfo> {
        try {
            const res = await this.init().files.update({
                fileId: parseDriveId(fileId),
                requestBody: { name },
                fields: FILE_FIELDS,
                supportsAllDrives: true,
            });
            return toFileInfo(res.data);
        } catch (error) {
            throw wrapGoogleError('Error while renaming file', error);
        }
    }

    /**
     * Moves a file or folder into another folder; it is removed from all its current parent folders.
     *
     * @param fileId file ID or URL
     * @param folder target folder ID or URL
     * @param alias configured alias of the target folder, used when folder is empty
     */
    public async move(fileId: string, folder?: string | null, alias?: string | null): Promise<DriveFileInfo> {
        const targetId = this.resolveFolderId(folder, alias);
        const id = parseDriveId(fileId);
        const drive = this.init();
        try {
            const current = await drive.files.get({ fileId: id, fields: 'parents', supportsAllDrives: true });
            const removeParents = (current.data.parents ?? []).filter(p => p !== targetId).join(',');
            const res = await drive.files.update({
                fileId: id,
                addParents: targetId,
                removeParents: removeParents || undefined,
                fields: FILE_FIELDS,
                supportsAllDrives: true,
            });
            this.log.debug(`Moved ${id} to ${targetId}`);
            return toFileInfo(res.data);
        } catch (error) {
            throw wrapGoogleError('Error while moving file', error);
        }
    }

    /**
     * Copies a file (folders cannot be copied by Google Drive).
     *
     * @param fileId file ID or URL
     * @param options name of the copy, target folder or alias; without folder and alias the copy stays next to the original
     */
    public async copy(fileId: string, options: CopyOptions = {}): Promise<DriveFileInfo> {
        const requestBody: drive_v3.Schema$File = {};
        if (options.name) {
            requestBody.name = options.name;
        }
        if (options.folder || options.alias) {
            requestBody.parents = [this.resolveFolderId(options.folder, options.alias)];
        }
        try {
            const res = await this.init().files.copy({
                fileId: parseDriveId(fileId),
                requestBody,
                fields: FILE_FIELDS,
                supportsAllDrives: true,
            });
            return toFileInfo(res.data);
        } catch (error) {
            throw wrapGoogleError('Error while copying file', error);
        }
    }

    /**
     * Moves a file or folder to the trash. Google deletes it for good after 30 days.
     *
     * @param fileId file ID or URL
     */
    public async trash(fileId: string): Promise<DriveFileInfo> {
        try {
            const res = await this.init().files.update({
                fileId: parseDriveId(fileId),
                requestBody: { trashed: true },
                fields: FILE_FIELDS,
                supportsAllDrives: true,
            });
            return toFileInfo(res.data);
        } catch (error) {
            throw wrapGoogleError('Error while trashing file', error);
        }
    }
}

function toFileInfo(file: drive_v3.Schema$File): DriveFileInfo {
    const mimeType = file.mimeType ?? '';
    const info: DriveFileInfo = {
        id: file.id ?? '',
        name: file.name ?? '',
        mimeType,
        isFolder: mimeType === FOLDER_MIME_TYPE,
    };
    if (file.size !== undefined && file.size !== null) {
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
    if (typeof file.trashed === 'boolean') {
        info.trashed = file.trashed;
    }
    if (file.driveId) {
        info.driveId = file.driveId;
    }
    return info;
}

function toUploadResult(file: drive_v3.Schema$File, name: string, updated: boolean): UploadResult {
    const result: UploadResult = { id: file.id ?? '', name: file.name ?? name, updated };
    if (file.webViewLink) {
        result.webViewLink = file.webViewLink;
    }
    return result;
}

function googleAppsType(mimeType: string): string {
    const type = mimeType.substring(GOOGLE_APPS_MIME_PREFIX.length);
    return { document: 'Docs', spreadsheet: 'Sheets', presentation: 'Slides', drawing: 'Drawings' }[type] ?? type;
}

/**
 * Returns the export MIME type and file extension for a format key (pdf, docx, ...) or a MIME type.
 *
 * @param format format key or MIME type
 */
export function resolveExportFormat(format: string): { mimeType: string; extension: string } {
    const key = format.trim().toLowerCase().replace(/^\./, '');
    const known = EXPORT_FORMATS[key === 'jpeg' ? 'jpg' : key];
    if (known) {
        return known;
    }
    if (key.includes('/')) {
        const byMime = Object.values(EXPORT_FORMATS).find(f => f.mimeType === key);
        return byMime ?? { mimeType: format.trim(), extension: '' };
    }
    throw new Error(`Unknown export format ${format}. Supported: ${Object.keys(EXPORT_FORMATS).join(', ')}`);
}

/**
 * A target that is an existing directory or ends with a path separator gets the file name appended.
 * Missing parent directories are created.
 *
 * @param target path from the message
 * @param fileName file name to use for a directory target
 */
export function resolveTargetPath(target: string, fileName: string): string {
    let filePath = target;
    const endsWithSeparator = /[\\/]$/.test(target);
    let isDirectory = endsWithSeparator;
    if (!isDirectory) {
        try {
            isDirectory = fs.statSync(target).isDirectory();
        } catch {
            isDirectory = false;
        }
    }
    if (isDirectory) {
        filePath = path.join(target, fileName);
    }
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    return filePath;
}

/**
 * Writes the stream into a temporary file first and renames it, so an aborted transfer leaves no half file.
 *
 * @param stream response body
 * @param filePath final path
 */
async function writeStream(stream: Readable, filePath: string): Promise<number> {
    const tmpPath = `${filePath}.part`;
    try {
        await pipeline(stream, fs.createWriteStream(tmpPath));
        fs.renameSync(tmpPath, filePath);
    } catch (error) {
        fs.rmSync(tmpPath, { force: true });
        throw error;
    }
    return fs.statSync(filePath).size;
}

/**
 * Splits "<metaId>/<path>" of the ioBroker file storage. Leading slashes are ignored; ".." is not allowed.
 *
 * @param value path from the message, e.g. "0_userdata.0/reports/energy.pdf"
 */
export function parseIoBrokerPath(value: string): { metaId: string; filePath: string } {
    const normalized = value.trim().replace(/\\/g, '/').replace(/^\/+/, '');
    const slash = normalized.indexOf('/');
    const metaId = slash === -1 ? normalized : normalized.substring(0, slash);
    const filePath = slash === -1 ? '' : normalized.substring(slash + 1);
    if (!metaId) {
        throw new Error(
            `Invalid ioBroker file path ${value}: expected "<metaId>/<path>", e.g. "0_userdata.0/report.pdf"`,
        );
    }
    if (filePath.split('/').some(part => part === '..')) {
        throw new Error(`Invalid ioBroker file path ${value}: ".." is not allowed`);
    }
    return { metaId, filePath };
}

/**
 * Returns metaId and file path for a target in the ioBroker file storage. A target without path or ending with a
 * slash gets the file name appended.
 *
 * @param target target from the message, e.g. "0_userdata.0/reports/"
 * @param fileName file name to use for a directory target
 */
export function resolveIoBrokerTarget(target: string, fileName: string): { metaId: string; filePath: string } {
    const { metaId, filePath } = parseIoBrokerPath(target);
    if (!filePath || filePath.endsWith('/')) {
        return { metaId, filePath: `${filePath}${fileName}` };
    }
    return { metaId, filePath };
}

async function readAll(stream: Readable): Promise<Buffer> {
    const chunks: Buffer[] = [];
    for await (const chunk of stream) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    return Buffer.concat(chunks);
}
