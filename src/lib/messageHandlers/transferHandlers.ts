import fs from 'node:fs';
import { STORAGE_KINDS, type DriveUtils, type StorageKind, type TransferResult, type UploadResult } from '../drive';
import { preferValue } from '../validation';

/**
 * Reads the optional storage parameter: host (default) or iobroker.
 *
 * @param value raw value from the message
 */
export function parseStorage(value: unknown): StorageKind {
    if (value === undefined || value === null || value === '') {
        return 'host';
    }
    const storage = typeof value === 'string' ? value.trim().toLowerCase() : '';
    if (!(STORAGE_KINDS as readonly string[]).includes(storage)) {
        throw new Error(`Invalid parameter storage: ${JSON.stringify(value)}. Supported: ${STORAGE_KINDS.join(', ')}`);
    }
    return storage as StorageKind;
}

function rejectWith(log: ioBroker.Logger, error: unknown): Promise<never> {
    const err = error instanceof Error ? error : new Error(String(error));
    log.error(err.message);
    return Promise.reject(err);
}

/**
 * Downloads a binary file from Google Drive to the ioBroker host or the ioBroker file storage.
 *
 * @param drive The DriveUtils instance to use.
 * @param log The logger instance for logging.
 * @param message The message containing parameters for the operation.
 */
export function handleDownload(
    drive: DriveUtils,
    log: ioBroker.Logger,
    message: Record<string, any>,
): Promise<TransferResult> {
    const data: Record<string, any> = (message.message as Record<string, any>) ?? {};
    if (!data.fileId || !data.target) {
        log.error("Missing parameters for download: 'fileId', 'target'");
        return Promise.reject(new Error('Missing parameters for download'));
    }
    let storage: StorageKind;
    try {
        storage = parseStorage(data.storage);
    } catch (error) {
        return rejectWith(log, error);
    }
    return drive.download(String(data.fileId), String(data.target), storage);
}

/**
 * Exports a Google Docs, Sheets, Slides or Drawings file to the ioBroker host or the ioBroker file storage.
 *
 * @param drive The DriveUtils instance to use.
 * @param log The logger instance for logging.
 * @param message The message containing parameters for the operation.
 */
export function handleExport(
    drive: DriveUtils,
    log: ioBroker.Logger,
    message: Record<string, any>,
): Promise<TransferResult> {
    const data: Record<string, any> = (message.message as Record<string, any>) ?? {};
    if (!data.fileId || !data.format || !data.target) {
        log.error("Missing parameters for export: 'fileId', 'format', 'target'");
        return Promise.reject(new Error('Missing parameters for export'));
    }
    let storage: StorageKind;
    try {
        storage = parseStorage(data.storage);
    } catch (error) {
        return rejectWith(log, error);
    }
    return drive.exportFile(String(data.fileId), String(data.format), String(data.target), storage);
}

/**
 * Uploads a file of the ioBroker host or the ioBroker file storage to a Google Drive folder.
 * The names target and parentFolder of the google-spreadsheet upload command are accepted as well.
 *
 * @param drive The DriveUtils instance to use.
 * @param log The logger instance for logging.
 * @param message The message containing parameters for the operation.
 */
export function handleUpload(
    drive: DriveUtils,
    log: ioBroker.Logger,
    message: Record<string, any>,
): Promise<UploadResult> {
    const data: Record<string, any> = (message.message as Record<string, any>) ?? {};
    const source = data.source;
    if (!source) {
        log.error("Missing parameter for upload: 'source'");
        return Promise.reject(new Error('Missing parameters for upload'));
    }
    let storage: StorageKind;
    try {
        storage = parseStorage(data.storage);
    } catch (error) {
        return rejectWith(log, error);
    }
    if (storage === 'host') {
        let isFile = false;
        try {
            isFile = fs.statSync(source).isFile();
        } catch {
            isFile = false;
        }
        if (!isFile) {
            log.error(`Source file for upload not found or not a regular file: ${source}`);
            return Promise.reject(new Error(`Source file for upload not found: ${source}`));
        }
    }
    return drive.upload(String(source), {
        name: preferValue(data.name, data.target) ?? undefined,
        folder: preferValue(data.folder, data.parentFolder) ?? undefined,
        alias: data.alias,
        mimeType: data.mimeType,
        overwrite: data.overwrite === true,
        storage,
    });
}
