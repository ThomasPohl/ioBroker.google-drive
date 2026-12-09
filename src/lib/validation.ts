/**
 * Returns primary unless it is undefined or null, then fallback. Used for deprecated parameter names.
 *
 * @param primary value of the current parameter name
 * @param fallback value of the deprecated parameter name
 */
export function preferValue<T>(primary: T | undefined | null, fallback: T | undefined | null): T | undefined | null {
    return primary !== undefined && primary !== null ? primary : fallback;
}

/**
 * Accepts a Drive file or folder ID, or a URL that contains one, and returns the ID.
 * Supported URLs: .../folders/<id>, .../d/<id>/..., ...?id=<id>
 *
 * @param value ID or URL
 */
export function parseDriveId(value: string): string {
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

/**
 * Escapes a value for a string literal in a Drive search query (q parameter).
 *
 * @param value raw value
 */
export function escapeQueryValue(value: string): string {
    return value.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

/**
 * Replaces characters that are not allowed in file names on common file systems.
 *
 * @param name file name from Google Drive
 */
export function sanitizeFileName(name: string): string {
    // eslint-disable-next-line no-control-regex
    const cleaned = name.replace(/[<>:"/\\|?*\u0000-\u001F]/g, '_').trim();
    return cleaned.length > 0 ? cleaned : 'unnamed';
}

/**
 * Reads an optional positive integer parameter.
 *
 * @param value raw value from the message
 * @param label parameter name for the error message
 * @param max upper limit
 */
export function optionalPositiveInt(value: unknown, label: string, max: number): number | undefined {
    if (value === undefined || value === null || value === '') {
        return undefined;
    }
    const num = Number(value);
    if (!Number.isInteger(num) || num < 1 || num > max) {
        throw new Error(`Invalid parameter ${label}: expected a whole number from 1 to ${max}`);
    }
    return num;
}
