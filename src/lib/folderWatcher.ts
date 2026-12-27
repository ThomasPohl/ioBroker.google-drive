import type { DriveFileInfo, DriveUtils } from './drive';
import { parseDriveId } from './validation';

/** A configured folder with watch enabled */
export interface WatchTarget {
    /** Part of the state ID: folders.<key>.*/
    key: string;
    folderId: string;
    alias: string;
}

/** Writes a state below the adapter namespace with ack = true */
export type StateWriter = (id: string, value: ioBroker.StateValue) => Promise<unknown>;

export const DEFAULT_POLL_INTERVAL_MINUTES = 5;
export const MIN_POLL_INTERVAL_MINUTES = 1;
export const MAX_POLL_INTERVAL_MINUTES = 1440;

/**
 * Turns an alias into a part of a state ID: letters, digits, _ and -; everything else becomes _.
 *
 * @param value alias or folder ID
 */
export function toStateKey(value: string): string {
    return value
        .trim()
        .replace(/[^\p{Ll}\p{Lu}\p{Nd}_-]+/gu, '_')
        .replace(/^_+|_+$/g, '');
}

/**
 * Returns the folders of the configuration that have watch enabled. The state key is the alias, or the folder ID
 * without alias; a folder whose key is already taken (ignoring upper and lower case) is skipped with a warning.
 *
 * @param config adapter configuration
 * @param log adapter logger
 */
export function buildWatchTargets(config: ioBroker.AdapterConfig, log: ioBroker.Logger): WatchTarget[] {
    const targets: WatchTarget[] = [];
    for (const folder of config.folders ?? []) {
        if (!folder.watch || !folder.folderId) {
            continue;
        }
        const folderId = parseDriveId(folder.folderId);
        const key = toStateKey(folder.alias || folderId);
        if (!key) {
            log.warn(`Folder ${folderId} is not watched: its alias gives no valid state ID`);
            continue;
        }
        if (targets.some(t => t.key.toLowerCase() === key.toLowerCase())) {
            log.warn(`Folder ${folderId} is not watched: another watched folder already uses the state ID ${key}`);
            continue;
        }
        targets.push({ key, folderId, alias: folder.alias ?? '' });
    }
    return targets;
}

/**
 * Returns the poll interval in milliseconds; at least one minute, at most one day, default five minutes.
 *
 * @param minutes configured interval in minutes
 */
export function pollIntervalMs(minutes: unknown): number {
    const value = Number(minutes);
    const safe = Number.isFinite(value) && value > 0 ? value : DEFAULT_POLL_INTERVAL_MINUTES;
    return Math.min(MAX_POLL_INTERVAL_MINUTES, Math.max(MIN_POLL_INTERVAL_MINUTES, safe)) * 60_000;
}

/**
 * Watches folders by polling the Drive changes feed. Only when a change touches a watched folder (a file whose
 * parents include it, or a file that was in it at the last look) is that folder listed again. The states are
 * folders.<key>.fileCount, folders.<key>.lastChange and folders.<key>.newFiles.
 */
export class FolderWatcher {
    private pageToken: string | undefined;
    /** File IDs per state key from the last listing */
    private readonly snapshots = new Map<string, Set<string>>();
    private running = false;

    /**
     * @param drive Drive operations
     * @param log adapter logger
     * @param targets folders to watch
     * @param writeState writes a state with ack = true
     * @param now clock, replaceable in tests
     */
    public constructor(
        private readonly drive: DriveUtils,
        private readonly log: ioBroker.Logger,
        private readonly targets: WatchTarget[],
        private readonly writeState: StateWriter,
        private readonly now: () => number = Date.now,
    ) {}

    /**
     * Polls once. The first call (and the first call after an error) takes a new start token and lists every
     * watched folder; later calls only list folders that the changes feed mentions. Errors are logged, not thrown.
     *
     * @returns false when a request failed
     */
    public async poll(): Promise<boolean> {
        if (this.running || this.targets.length === 0) {
            return true;
        }
        this.running = true;
        try {
            if (!this.pageToken) {
                const token = await this.drive.getStartPageToken();
                for (const target of this.targets) {
                    await this.refresh(target, false);
                }
                this.pageToken = token;
                return true;
            }
            const { changes, newStartPageToken } = await this.drive.listChanges(this.pageToken);
            const affected = this.targets.filter(target => {
                const known = this.snapshots.get(target.key);
                return changes.some(c => c.parents.includes(target.folderId) || known?.has(c.fileId));
            });
            for (const target of affected) {
                await this.refresh(target, true);
            }
            this.pageToken = newStartPageToken;
            return true;
        } catch (error) {
            // Start over with a new token next time; the snapshots stay, so new files are still found.
            this.pageToken = undefined;
            this.log.warn(`Folder watch failed: ${error instanceof Error ? error.message : String(error)}`);
            return false;
        } finally {
            this.running = false;
        }
    }

    /**
     * Lists the folder again and updates its states.
     *
     * @param target the folder
     * @param touched true when the changes feed reported a change in the folder (also a modified file); false after
     * a (re)start, then lastChange is only set when files were added or removed since the last listing
     */
    private async refresh(target: WatchTarget, touched: boolean): Promise<void> {
        const files = await this.drive.listAll(target.folderId);
        const previous = this.snapshots.get(target.key);
        const ids = new Set(files.map(f => f.id));
        this.snapshots.set(target.key, ids);
        const prefix = `folders.${target.key}`;
        await this.writeState(`${prefix}.fileCount`, files.length);
        if (!previous) {
            return;
        }
        const newFiles: DriveFileInfo[] = files.filter(f => !previous.has(f.id));
        const removed = [...previous].filter(id => !ids.has(id)).length;
        if (!touched && newFiles.length === 0 && removed === 0) {
            return;
        }
        this.log.debug(`Folder ${target.key} changed: ${newFiles.length} new, ${removed} removed`);
        await this.writeState(`${prefix}.lastChange`, this.now());
        if (newFiles.length > 0) {
            await this.writeState(`${prefix}.newFiles`, JSON.stringify(newFiles));
        }
    }
}
