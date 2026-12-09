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
var validation_exports = {};
__export(validation_exports, {
  escapeQueryValue: () => escapeQueryValue,
  optionalPositiveInt: () => optionalPositiveInt,
  parseDriveId: () => parseDriveId,
  preferValue: () => preferValue,
  sanitizeFileName: () => sanitizeFileName
});
module.exports = __toCommonJS(validation_exports);
function preferValue(primary, fallback) {
  return primary !== void 0 && primary !== null ? primary : fallback;
}
function parseDriveId(value) {
  const trimmed = value.trim();
  const patterns = [/\/folders\/([\w-]+)/, /\/d\/([\w-]+)/, /[?&]id=([\w-]+)/];
  for (const pattern of patterns) {
    const match = pattern.exec(trimmed);
    if (match) {
      return match[1];
    }
  }
  return trimmed;
}
function escapeQueryValue(value) {
  return value.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}
function sanitizeFileName(name) {
  const cleaned = name.replace(/[<>:"/\\|?*\u0000-\u001F]/g, "_").trim();
  return cleaned.length > 0 ? cleaned : "unnamed";
}
function optionalPositiveInt(value, label, max) {
  if (value === void 0 || value === null || value === "") {
    return void 0;
  }
  const num = Number(value);
  if (!Number.isInteger(num) || num < 1 || num > max) {
    throw new Error(`Invalid parameter ${label}: expected a whole number from 1 to ${max}`);
  }
  return num;
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  escapeQueryValue,
  optionalPositiveInt,
  parseDriveId,
  preferValue,
  sanitizeFileName
});
//# sourceMappingURL=validation.js.map
