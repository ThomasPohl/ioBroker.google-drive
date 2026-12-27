import { auth as googleAuth, drive as createDrive, type drive_v3 } from '@googleapis/drive';

export const SCOPE_DRIVE = 'https://www.googleapis.com/auth/drive';
export const SCOPE_DRIVE_READONLY = 'https://www.googleapis.com/auth/drive.readonly';

/** Timeout of a request to Google in milliseconds; the Google client itself has none */
export const REQUEST_TIMEOUT_MS = 30_000;
/** Timeout of requests that transfer file content; it covers the whole transfer, so it is much longer */
export const TRANSFER_TIMEOUT_MS = 60 * 60_000;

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
            const auth = new googleAuth.GoogleAuth({
                credentials: {
                    client_email: this.config.serviceAccountEmail,
                    private_key: this.formatPrivateKey(this.config.privateKey),
                },
                // drive.file would only cover files this adapter created itself, not folders shared with the
                // service account, so the adapter uses drive (or drive.readonly).
                scopes: [this.getScope()],
                // also covers the token request
                clientOptions: { transporterOptions: { timeout: REQUEST_TIMEOUT_MS } },
            });
            this.driveClient = createDrive({ version: 'v3', auth, timeout: REQUEST_TIMEOUT_MS });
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
