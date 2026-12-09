# Export Google Docs, Sheets and Slides

➡️ See the [sendTo API documentation](../sendTo-API.md) for general usage and all available commands.

`export` converts a Google Workspace file and saves the result on the ioBroker host.

Used API endpoint: https://developers.google.com/workspace/drive/api/reference/rest/v3/files/export

Parameters:
- `fileId`: file ID or URL of a Google Docs, Sheets, Slides or Drawings file.
- `format`: one of the formats below, or a MIME type.
- `target`: path on the host. An existing directory, or a path ending with `/`, gets `<file name>.<format>`.

| File type | Formats |
|-----------|---------|
| Docs      | `pdf`, `docx`, `odt`, `rtf`, `txt`, `html`, `zip` (HTML), `epub`, `md` |
| Sheets    | `xlsx`, `ods`, `csv`, `tsv`, `pdf`, `zip` (HTML) |
| Slides    | `pptx`, `odp`, `pdf`, `txt` |
| Drawings  | `pdf`, `jpg`, `png`, `svg` |
| Apps Script | `json` |

Limits from Google: an export can be at most 10 MB; `csv` and `tsv` contain only the first sheet. See
[export formats](https://developers.google.com/workspace/drive/api/guides/ref-export-formats).

**Callback result:** `{ id, name, mimeType, path, size }`, or `{ error }`.

## Javascript

```javascript
sendTo('google-drive.0', 'export', { fileId: '1Sheet', format: 'csv', target: '/opt/iobroker/exports/energy.csv' }, result => {
    if (result.error) {
        log(result.error, 'error');
        return;
    }
    log(`Exported ${result.name} to ${result.path}`);
});
```
