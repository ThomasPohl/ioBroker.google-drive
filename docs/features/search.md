# Search files

➡️ See the [sendTo API documentation](../sendTo-API.md) for general usage and all available commands.

`search` finds files the service account can see. All given criteria are combined with *and*; at least one is
required. Trashed files are left out unless `includeTrashed` is `true`.

Used API endpoint: https://developers.google.com/workspace/drive/api/reference/rest/v3/files/list

Parameters:
- `name` (optional): part of the file name (`name contains`).
- `mimeType` (optional): exact MIME type, e.g. `application/pdf`, `application/vnd.google-apps.spreadsheet` or
  `application/vnd.google-apps.folder`.
- `modifiedAfter` (optional): ISO date or date-time, e.g. `2026-12-01`.
- `folder` / `alias` (optional): only direct children of this folder. Unlike `list`, `search` does **not** fall back
  to the default folder; without both, everything the service account can see is searched.
- `query` (optional): raw [Drive query](https://developers.google.com/workspace/drive/api/guides/search-files),
  e.g. `starred = true`.
- `pageSize`, `pageToken`, `includeTrashed`: as for [list](list.md).

**Callback result:** `{ files: [file, ...], nextPageToken? }`, or `{ error }`.

## Javascript

```javascript
// PDF files changed in the last 7 days in the folder with alias "invoices"
const since = new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString();
sendTo('google-drive.0', 'search', { alias: 'invoices', mimeType: 'application/pdf', modifiedAfter: since }, result => {
    if (result.error) {
        log(result.error, 'error');
        return;
    }
    log(`${result.files.length} new invoices`);
});
```
