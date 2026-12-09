/**
 * Export formats for Google Workspace files (Docs, Sheets, Slides, Drawings, Apps Script), used by the export command.
 * See https://developers.google.com/workspace/drive/api/guides/ref-export-formats
 */
export const EXPORT_FORMATS: Record<string, { mimeType: string; extension: string }> = {
    pdf: { mimeType: 'application/pdf', extension: 'pdf' },
    docx: {
        mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        extension: 'docx',
    },
    odt: { mimeType: 'application/vnd.oasis.opendocument.text', extension: 'odt' },
    rtf: { mimeType: 'application/rtf', extension: 'rtf' },
    txt: { mimeType: 'text/plain', extension: 'txt' },
    html: { mimeType: 'text/html', extension: 'html' },
    zip: { mimeType: 'application/zip', extension: 'zip' },
    epub: { mimeType: 'application/epub+zip', extension: 'epub' },
    md: { mimeType: 'text/markdown', extension: 'md' },
    xlsx: { mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', extension: 'xlsx' },
    ods: { mimeType: 'application/x-vnd.oasis.opendocument.spreadsheet', extension: 'ods' },
    csv: { mimeType: 'text/csv', extension: 'csv' },
    tsv: { mimeType: 'text/tab-separated-values', extension: 'tsv' },
    pptx: {
        mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        extension: 'pptx',
    },
    odp: { mimeType: 'application/vnd.oasis.opendocument.presentation', extension: 'odp' },
    jpg: { mimeType: 'image/jpeg', extension: 'jpg' },
    png: { mimeType: 'image/png', extension: 'png' },
    svg: { mimeType: 'image/svg+xml', extension: 'svg' },
    json: { mimeType: 'application/vnd.google-apps.script+json', extension: 'json' },
};

/** Prefix of the MIME types of Google Workspace files, which can only be exported, not downloaded */
export const GOOGLE_APPS_MIME_PREFIX = 'application/vnd.google-apps.';
export const FOLDER_MIME_TYPE = 'application/vnd.google-apps.folder';
