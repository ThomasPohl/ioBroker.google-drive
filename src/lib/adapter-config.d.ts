// This file extends the AdapterConfig type from "@types/iobroker"

// Augment the globally declared type ioBroker.AdapterConfig
declare global {
    namespace ioBroker {
        interface DriveFolder {
            folderId: string;
            alias: string;
            isDefault?: boolean;
            /** true: poll the folder and keep folders.<alias>.* states up to date */
            watch?: boolean;
        }
        interface AdapterConfig {
            serviceAccountEmail: string;
            privateKey: string;
            /** true: drive.readonly scope, commands that change Google Drive are rejected */
            readOnly: boolean;
            folders: DriveFolder[];
            /** Poll interval of the folder watch in minutes */
            pollInterval: number;
        }
    }
}

// this is required so the above AdapterConfig is found by TypeScript / type checking
export type DriveFolder = ioBroker.DriveFolder;
export type AdapterConfig = ioBroker.AdapterConfig;
export {};
