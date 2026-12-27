"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);
var folderWatcher_exports = {};
__export(folderWatcher_exports, {
  DEFAULT_POLL_INTERVAL_MINUTES: () => DEFAULT_POLL_INTERVAL_MINUTES,
  FolderWatcher: () => FolderWatcher,
  MAX_POLL_INTERVAL_MINUTES: () => MAX_POLL_INTERVAL_MINUTES,
  MIN_POLL_INTERVAL_MINUTES: () => MIN_POLL_INTERVAL_MINUTES,
  buildWatchTargets: () => buildWatchTargets,
  pollIntervalMs: () => pollIntervalMs,
  toStateKey: () => toStateKey
});
module.exports = __toCommonJS(folderWatcher_exports);
var import_validation = require("./validation");
const DEFAULT_POLL_INTERVAL_MINUTES = 5;
const MIN_POLL_INTERVAL_MINUTES = 1;
const MAX_POLL_INTERVAL_MINUTES = 1440;
function toStateKey(value) {
  return value.trim().replace(/[^\p{Ll}\p{Lu}\p{Nd}_-]+/gu, "_").replace(/^_+|_+$/g, "");
}
function buildWatchTargets(config, log) {
  const targets = [];
  for (const folder of config.folders ?? []) {
    if (!folder.watch || !folder.folderId) {
      continue;
    }
    const folderId = (0, import_validation.parseDriveId)(folder.folderId);
    const key = toStateKey(folder.alias || folderId);
    if (!key) {
      log.warn(`Folder ${folderId} is not watched: its alias gives no valid state ID`);
      continue;
    }
    if (targets.some((t) => t.key.toLowerCase() === key.toLowerCase())) {
      log.warn(`Folder ${folderId} is not watched: another watched folder already uses the state ID ${key}`);
      continue;
    }
    targets.push({ key, folderId, alias: folder.alias ?? "" });
  }
  return targets;
}
function pollIntervalMs(minutes) {
  const value = Number(minutes);
  const safe = Number.isFinite(value) && value > 0 ? value : DEFAULT_POLL_INTERVAL_MINUTES;
  return Math.min(MAX_POLL_INTERVAL_MINUTES, Math.max(MIN_POLL_INTERVAL_MINUTES, safe)) * 6e4;
}
class FolderWatcher {
  /**
   * @param drive Drive operations
   * @param log adapter logger
   * @param targets folders to watch
   * @param writeState writes a state with ack = true
   * @param now clock, replaceable in tests
   */
  constructor(drive, log, targets, writeState, now = Date.now) {
    this.drive = drive;
    this.log = log;
    this.targets = targets;
    this.writeState = writeState;
    this.now = now;
  }
  drive;
  log;
  targets;
  writeState;
  now;
  pageToken;
  /** File IDs per state key from the last listing */
  snapshots = /* @__PURE__ */ new Map();
  running = false;
  /**
   * Polls once. The first call (and the first call after an error) takes a new start token and lists every
   * watched folder; later calls only list folders that the changes feed mentions. Errors are logged, not thrown.
   *
   * @returns false when a request failed
   */
  async poll() {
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
      const affected = this.targets.filter((target) => {
        const known = this.snapshots.get(target.key);
        return changes.some((c) => c.parents.includes(target.folderId) || known?.has(c.fileId));
      });
      for (const target of affected) {
        await this.refresh(target, true);
      }
      this.pageToken = newStartPageToken;
      return true;
    } catch (error) {
      this.pageToken = void 0;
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
  async refresh(target, touched) {
    const files = await this.drive.listAll(target.folderId);
    const previous = this.snapshots.get(target.key);
    const ids = new Set(files.map((f) => f.id));
    this.snapshots.set(target.key, ids);
    const prefix = `folders.${target.key}`;
    await this.writeState(`${prefix}.fileCount`, files.length);
    if (!previous) {
      return;
    }
    const newFiles = files.filter((f) => !previous.has(f.id));
    const removed = [...previous].filter((id) => !ids.has(id)).length;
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
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  DEFAULT_POLL_INTERVAL_MINUTES,
  FolderWatcher,
  MAX_POLL_INTERVAL_MINUTES,
  MIN_POLL_INTERVAL_MINUTES,
  buildWatchTargets,
  pollIntervalMs,
  toStateKey
});
//# sourceMappingURL=folderWatcher.js.map
