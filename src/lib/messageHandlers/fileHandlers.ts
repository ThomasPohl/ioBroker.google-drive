import type { DriveFileInfo, DriveUtils, FileListResult } from '../drive';
import { optionalPositiveInt } from '../validation';

const MAX_PAGE_SIZE = 1000;

/**
 * Lists the files and folders directly inside a folder.
 *
 * @param drive The DriveUtils instance to use.
 * @param log The logger instance for logging.
 * @param message The message containing parameters for the operation.
 */
export function handleList(
    drive: DriveUtils,
    log: ioBroker.Logger,
    message: Record<string, any>,
): Promise<FileListResult> {
    const data: Record<string, any> = (message.message as Record<string, any>) ?? {};
    try {
        const pageSize = optionalPositiveInt(data.pageSize, 'pageSize', MAX_PAGE_SIZE);
        return drive.list(data.folder, data.alias, {
            pageSize,
            pageToken: data.pageToken,
            includeTrashed: data.includeTrashed === true,
        });
    } catch (error) {
        const err = error instanceof Error ? error : new Error(String(error));
        log.error(err.message);
        return Promise.reject(err);
    }
}

/**
 * Searches files by name, MIME type, modification date, folder or a raw Drive query.
 *
 * @param drive The DriveUtils instance to use.
 * @param log The logger instance for logging.
 * @param message The message containing parameters for the operation.
 */
export function handleSearch(
    drive: DriveUtils,
    log: ioBroker.Logger,
    message: Record<string, any>,
): Promise<FileListResult> {
    const data: Record<string, any> = (message.message as Record<string, any>) ?? {};
    const { name, mimeType, modifiedAfter, folder, alias, query } = data;
    if (!name && !mimeType && !modifiedAfter && !folder && !alias && !query) {
        log.error(
            "Missing parameters for search: at least one of 'name', 'mimeType', 'modifiedAfter', 'folder', 'alias', 'query'",
        );
        return Promise.reject(new Error('Missing parameters for search'));
    }
    try {
        const pageSize = optionalPositiveInt(data.pageSize, 'pageSize', MAX_PAGE_SIZE);
        return drive.search({
            name,
            mimeType,
            modifiedAfter,
            folder,
            alias,
            query,
            pageSize,
            pageToken: data.pageToken,
            includeTrashed: data.includeTrashed === true,
        });
    } catch (error) {
        const err = error instanceof Error ? error : new Error(String(error));
        log.error(err.message);
        return Promise.reject(err);
    }
}

/**
 * Reads the metadata of one file or folder.
 *
 * @param drive The DriveUtils instance to use.
 * @param log The logger instance for logging.
 * @param message The message containing parameters for the operation.
 */
export function handleGetInfo(
    drive: DriveUtils,
    log: ioBroker.Logger,
    message: Record<string, any>,
): Promise<DriveFileInfo> {
    const data: Record<string, any> = (message.message as Record<string, any>) ?? {};
    if (!data.fileId) {
        log.error("Missing parameter for getInfo: 'fileId'");
        return Promise.reject(new Error('Missing parameters for getInfo'));
    }
    return drive.getInfo(String(data.fileId));
}
