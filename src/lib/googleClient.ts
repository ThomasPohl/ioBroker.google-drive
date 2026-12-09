import { google } from 'googleapis';
import type { drive_v3 } from 'googleapis';

export const SCOPE_DRIVE = 'https://www.googleapis.com/auth/drive';
export const SCOPE_DRIVE_READONLY = 'https://www.googleapis.com/auth/drive.readonly';

/**
 * Creates the authenticated Google Drive client for the configured service account.
 */
export class GoogleClient {
    private driveClient: drive_v3.Drive | null = null;

    /**
     * @param config adapter configuration with service account and read-only flag
     */
    public constructor(private readonly config: ioBroker.AdapterConfig) {}

    /** The OAuth scope the client requests: drive.readonly in read-only mode, otherwise drive */
    public getScope(): string {
        return this.config.readOnly ? SCOPE_DRIVE_READONLY : SCOPE_DRIVE;
    }

    /** Returns the Drive v3 client; it is created on first use. */
    public getDriveClient(): drive_v3.Drive {
        if (!this.driveClient) {
            const auth = new google.auth.GoogleAuth({
                credentials: {
                    client_email: this.config.serviceAccountEmail,
                    private_key: this.formatPrivateKey(this.config.privateKey),
                },
                // drive.file would only cover files this adapter created itself, not folders shared with the
                // service account, so the adapter uses drive (or drive.readonly).
                scopes: [this.getScope()],
            });
            this.driveClient = google.drive({ version: 'v3', auth });
        }
        return this.driveClient;
    }

    /**
     * Turns escaped line breaks (\\n) from a copied JSON key into real line breaks.
     *
     * @param privateKey key from the configuration
     */
    public formatPrivateKey(privateKey: string): string | undefined {
        if (privateKey) {
            return privateKey.replace(/\\n/g, '\n');
        }
        return undefined;
    }
}
