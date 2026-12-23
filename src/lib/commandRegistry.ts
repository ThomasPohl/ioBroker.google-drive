import {
    handleCopy,
    handleCreateFolder,
    handleDownload,
    handleExport,
    handleGetInfo,
    handleList,
    handleMove,
    handleRename,
    handleSearch,
    handleTrash,
    handleUpload,
} from './messageHandlers';

/**
 * All sendTo commands except help. write = the command changes Google Drive; such commands are rejected in read-only
 * mode.
 */
export const COMMAND_REGISTRY = {
    list: { handler: handleList, logMessage: 'list folder', write: false },
    search: { handler: handleSearch, logMessage: 'search files', write: false },
    getInfo: { handler: handleGetInfo, logMessage: 'get file info', write: false },
    download: { handler: handleDownload, logMessage: 'download file', write: false },
    export: { handler: handleExport, logMessage: 'export file', write: false },
    upload: { handler: handleUpload, logMessage: 'upload file', write: true },
    createFolder: { handler: handleCreateFolder, logMessage: 'create folder', write: true },
    rename: { handler: handleRename, logMessage: 'rename file', write: true },
    move: { handler: handleMove, logMessage: 'move file', write: true },
    copy: { handler: handleCopy, logMessage: 'copy file', write: true },
    trash: { handler: handleTrash, logMessage: 'trash file', write: true },
} as const;

export type CommandName = keyof typeof COMMAND_REGISTRY;
