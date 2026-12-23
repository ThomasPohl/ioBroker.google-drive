# Export Google Docs, Sheets and Slides

➡️ See the [sendTo API documentation](../sendTo-API.md) for general usage and all available commands.

`export` converts a Google Workspace file and saves the result on the ioBroker host or in the ioBroker file storage.

Used API endpoint: https://developers.google.com/workspace/drive/api/reference/rest/v3/files/export

Parameters:
- `fileId`: file ID or URL of a Google Docs, Sheets, Slides or Drawings file.
- `format`: one of the formats below, or a MIME type.
- `target`: where to save the file. A directory target gets `<file name>.<format>`.
- `storage` (optional): `host` (default, `target` is a path on the host) or `iobroker` (`target` is
  `<metaId>/<path>`, e.g. `0_userdata.0/exports/`). Same rules as for [download](download.md).

| File type | Formats |
|-----------|---------|
| Docs      | `pdf`, `docx`, `odt`, `rtf`, `txt`, `html`, `zip` (HTML), `epub`, `md` |
| Sheets    | `xlsx`, `ods`, `csv`, `tsv`, `pdf`, `zip` (HTML) |
| Slides    | `pptx`, `odp`, `pdf`, `txt` |
| Drawings  | `pdf`, `jpg`, `png`, `svg` |
| Apps Script | `json` |

Limits from Google: an export can be at most 10 MB; `csv` and `tsv` contain only the first sheet. See
[export formats](https://developers.google.com/workspace/drive/api/guides/ref-export-formats).

**Callback result:** `{ id, name, mimeType, path, size, storage }`, or `{ error }`.

## Javascript

```javascript
sendTo('google-drive.0', 'export', { fileId: '1Sheet', format: 'csv', target: '/opt/iobroker/exports/energy.csv' }, result => {
    if (result.error) {
        log(result.error, 'error');
        return;
    }
    log(`Exported ${result.name} to ${result.path}`);
});

// into the ioBroker file storage, e.g. to show it in a visualization
sendTo('google-drive.0', 'export', { fileId: '1Doc', format: 'pdf', target: '0_userdata.0/docs/', storage: 'iobroker' });
```
