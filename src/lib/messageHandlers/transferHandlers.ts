import fs from 'node:fs';
import type { DriveUtils, TransferResult, UploadResult } from '../drive';
import { preferValue } from '../validation';

/**
 * Downloads a binary file from Google Drive to the ioBroker host.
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
    return drive.download(String(data.fileId), String(data.target));
}

/**
 * Exports a Google Docs, Sheets, Slides or Drawings file to the ioBroker host.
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
    return drive.exportFile(String(data.fileId), String(data.format), String(data.target));
}

/**
 * Uploads a file of the ioBroker host to a Google Drive folder.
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
    return drive.upload(String(source), {
        name: preferValue(data.name, data.target) ?? undefined,
        folder: preferValue(data.folder, data.parentFolder) ?? undefined,
        alias: data.alias,
        mimeType: data.mimeType,
        overwrite: data.overwrite === true,
    });
}
