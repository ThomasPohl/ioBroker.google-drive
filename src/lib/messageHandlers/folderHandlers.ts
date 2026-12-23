import type { DriveFileInfo, DriveUtils } from '../drive';

type Message = Record<string, any>;

function payload(message: Message): Record<string, any> {
    return (message.message as Record<string, any>) ?? {};
}

function missing(log: ioBroker.Logger, command: string, fields: string[]): Promise<never> {
    log.error(`Missing parameters for ${command}: ${fields.map(f => `'${f}'`).join(', ')}`);
    return Promise.reject(new Error(`Missing parameters for ${command}`));
}

/**
 * Creates a folder in the given folder, the alias folder or the default folder.
 *
 * @param drive The DriveUtils instance to use.
 * @param log The logger instance for logging.
 * @param message The message containing parameters for the operation.
 */
export function handleCreateFolder(drive: DriveUtils, log: ioBroker.Logger, message: Message): Promise<DriveFileInfo> {
    const data = payload(message);
    if (!data.name) {
        return missing(log, 'createFolder', ['name']);
    }
    return drive.createFolder(String(data.name), data.folder, data.alias);
}

/**
 * Renames a file or folder.
 *
 * @param drive The DriveUtils instance to use.
 * @param log The logger instance for logging.
 * @param message The message containing parameters for the operation.
 */
export function handleRename(drive: DriveUtils, log: ioBroker.Logger, message: Message): Promise<DriveFileInfo> {
    const data = payload(message);
    if (!data.fileId || !data.name) {
        return missing(log, 'rename', ['fileId', 'name']);
    }
    return drive.rename(String(data.fileId), String(data.name));
}

/**
 * Moves a file or folder into the given folder, the alias folder or the default folder.
 *
 * @param drive The DriveUtils instance to use.
 * @param log The logger instance for logging.
 * @param message The message containing parameters for the operation.
 */
export function handleMove(drive: DriveUtils, log: ioBroker.Logger, message: Message): Promise<DriveFileInfo> {
    const data = payload(message);
    if (!data.fileId) {
        return missing(log, 'move', ['fileId']);
    }
    if (!data.folder && !data.alias) {
        // Moving into the default folder by accident is hard to notice; the target must be named.
        return missing(log, 'move', ['folder', 'alias']);
    }
    return drive.move(String(data.fileId), data.folder, data.alias);
}

/**
 * Copies a file; without folder and alias the copy stays in the folder of the original.
 *
 * @param drive The DriveUtils instance to use.
 * @param log The logger instance for logging.
 * @param message The message containing parameters for the operation.
 */
export function handleCopy(drive: DriveUtils, log: ioBroker.Logger, message: Message): Promise<DriveFileInfo> {
    const data = payload(message);
    if (!data.fileId) {
        return missing(log, 'copy', ['fileId']);
    }
    return drive.copy(String(data.fileId), {
        name: data.name ? String(data.name) : undefined,
        folder: data.folder || undefined,
        alias: data.alias || undefined,
    });
}

/**
 * Moves a file or folder to the trash.
 *
 * @param drive The DriveUtils instance to use.
 * @param log The logger instance for logging.
 * @param message The message containing parameters for the operation.
 */
export function handleTrash(drive: DriveUtils, log: ioBroker.Logger, message: Message): Promise<DriveFileInfo> {
    const data = payload(message);
    if (!data.fileId) {
        return missing(log, 'trash', ['fileId']);
    }
    return drive.trash(String(data.fileId));
}
