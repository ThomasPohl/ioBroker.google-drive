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
var googleClient_exports = {};
__export(googleClient_exports, {
  GoogleClient: () => GoogleClient,
  REQUEST_TIMEOUT_MS: () => REQUEST_TIMEOUT_MS,
  SCOPE_DRIVE: () => SCOPE_DRIVE,
  SCOPE_DRIVE_READONLY: () => SCOPE_DRIVE_READONLY,
  TRANSFER_TIMEOUT_MS: () => TRANSFER_TIMEOUT_MS
});
module.exports = __toCommonJS(googleClient_exports);
var import_googleapis = require("googleapis");
const SCOPE_DRIVE = "https://www.googleapis.com/auth/drive";
const SCOPE_DRIVE_READONLY = "https://www.googleapis.com/auth/drive.readonly";
const REQUEST_TIMEOUT_MS = 3e4;
const TRANSFER_TIMEOUT_MS = 60 * 6e4;
class GoogleClient {
  /**
   * @param config adapter configuration with service account and read-only flag
   */
  constructor(config) {
    this.config = config;
  }
  config;
  driveClient = null;
  /** The OAuth scope the client requests: drive.readonly in read-only mode, otherwise drive */
  getScope() {
    return this.config.readOnly ? SCOPE_DRIVE_READONLY : SCOPE_DRIVE;
  }
  /** Returns the Drive v3 client; it is created on first use. */
  getDriveClient() {
    if (!this.driveClient) {
      const auth = new import_googleapis.google.auth.GoogleAuth({
        credentials: {
          client_email: this.config.serviceAccountEmail,
          private_key: this.formatPrivateKey(this.config.privateKey)
        },
        // drive.file would only cover files this adapter created itself, not folders shared with the
        // service account, so the adapter uses drive (or drive.readonly).
        scopes: [this.getScope()],
        // also covers the token request
        clientOptions: { transporterOptions: { timeout: REQUEST_TIMEOUT_MS } }
      });
      this.driveClient = import_googleapis.google.drive({ version: "v3", auth, timeout: REQUEST_TIMEOUT_MS });
    }
    return this.driveClient;
  }
  /**
   * Turns escaped line breaks (\\n) from a copied JSON key into real line breaks.
   *
   * @param privateKey key from the configuration
   */
  formatPrivateKey(privateKey) {
    if (privateKey) {
      return privateKey.replace(/\\n/g, "\n");
    }
    return void 0;
  }
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  GoogleClient,
  REQUEST_TIMEOUT_MS,
  SCOPE_DRIVE,
  SCOPE_DRIVE_READONLY,
  TRANSFER_TIMEOUT_MS
});
//# sourceMappingURL=googleClient.js.map
