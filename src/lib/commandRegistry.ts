import { handleDownload, handleExport, handleGetInfo, handleList, handleSearch, handleUpload } from './messageHandlers';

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
} as const;

export type CommandName = keyof typeof COMMAND_REGISTRY;
