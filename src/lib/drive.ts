import fs from 'node:fs';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import type { Readable } from 'node:stream';
import type { drive_v3 } from 'googleapis';
import { GoogleClient } from './googleClient';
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

export interface TransferResult {
    id: string;
    name: string;
    mimeType: string;
    /** Path of the written file on the ioBroker host */
    path: string;
    size: number;
}

export interface UploadOptions {
    name?: string;
    folder?: string;
    alias?: string;
    mimeType?: string;
    /** true: replace the content of an existing file with the same name in the folder */
    overwrite?: boolean;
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
     */
    public constructor(
        private readonly config: ioBroker.AdapterConfig,
        private readonly log: ioBroker.Log,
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
     * Downloads a binary file (not a Google Docs/Sheets/Slides file) to the ioBroker host.
     *
     * @param fileId file ID or URL
     * @param target file path, or a directory (existing, or ending with a slash) to keep the Drive file name
     */
    public async download(fileId: string, target: string): Promise<TransferResult> {
        const info = await this.getInfo(fileId);
        if (info.isFolder) {
            throw new Error(`${info.name} is a folder and cannot be downloaded`);
        }
        if (info.mimeType.startsWith(GOOGLE_APPS_MIME_PREFIX)) {
            throw new Error(`${info.name} is a Google ${googleAppsType(info.mimeType)} file; use export instead`);
        }
        const filePath = resolveTargetPath(target, sanitizeFileName(info.name));
        try {
            const res = await this.init().files.get(
                { fileId: info.id, alt: 'media', supportsAllDrives: true },
                { responseType: 'stream' },
            );
            const size = await writeStream(res.data, filePath);
            this.log.debug(`Downloaded ${info.name} to ${filePath}`);
            return { id: info.id, name: info.name, mimeType: info.mimeType, path: filePath, size };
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
     */
    public async exportFile(fileId: string, format: string, target: string): Promise<TransferResult> {
        const exportFormat = resolveExportFormat(format);
        const info = await this.getInfo(fileId);
        if (!info.mimeType.startsWith(GOOGLE_APPS_MIME_PREFIX) || info.isFolder) {
            throw new Error(`${info.name} is not a Google Docs, Sheets, Slides or Drawings file; use download instead`);
        }
        const fileName = sanitizeFileName(
            exportFormat.extension ? `${info.name}.${exportFormat.extension}` : info.name,
        );
        const filePath = resolveTargetPath(target, fileName);
        try {
            const res = await this.init().files.export(
                { fileId: info.id, mimeType: exportFormat.mimeType },
                { responseType: 'stream' },
            );
            const size = await writeStream(res.data, filePath);
            this.log.debug(`Exported ${info.name} as ${exportFormat.mimeType} to ${filePath}`);
            return { id: info.id, name: info.name, mimeType: exportFormat.mimeType, path: filePath, size };
        } catch (error) {
            throw wrapGoogleError('Error while exporting file', error);
        }
    }

    /**
     * Uploads a file of the ioBroker host into a Drive folder.
     *
     * @param source path of the file on the ioBroker host
     * @param options target name, folder or alias, MIME type and overwrite
     */
    public async upload(source: string, options: UploadOptions = {}): Promise<UploadResult> {
        const folderId = this.resolveFolderId(options.folder, options.alias);
        const name = options.name || path.basename(source);
        const mimeType = options.mimeType || 'application/octet-stream';
        const drive = this.init();
        let body: fs.ReadStream | undefined;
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
            body = fs.createReadStream(source);
            const media = { mimeType, body };
            if (existingId) {
                const res = await drive.files.update({
                    fileId: existingId,
                    media,
                    fields: 'id,name,webViewLink',
                    supportsAllDrives: true,
                });
                this.log.debug(`Overwrote ${name} in folder ${folderId}`);
                return toUploadResult(res.data, name, true);
            }
            const res = await drive.files.create({
                requestBody: { name, parents: [folderId] },
                media,
                fields: 'id,name,webViewLink',
                supportsAllDrives: true,
            });
            this.log.debug(`Uploaded ${name} to folder ${folderId}`);
            return toUploadResult(res.data, name, false);
        } catch (error) {
            body?.destroy();
            throw wrapGoogleError('Error while uploading file', error);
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
