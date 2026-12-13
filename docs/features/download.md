# Download a file

➡️ See the [sendTo API documentation](../sendTo-API.md) for general usage and all available commands.

`download` saves a binary file (PDF, image, CSV, ZIP, ...) from Google Drive on the ioBroker host or in the ioBroker
file storage. Google Docs,
Sheets and Slides files have no binary content; use [export](export.md) for them.

Used API endpoint: https://developers.google.com/workspace/drive/api/reference/rest/v3/files/get with `alt=media`

Parameters:
- `fileId`: file ID or URL.
- `target`: where to save the file; see `storage`. Missing directories are created; an existing file is overwritten.
- `storage` (optional): `host` (default) or `iobroker`.
  - `host`: `target` is a path on the ioBroker host. An existing directory, or a path ending with `/`, keeps the Drive
    file name. The file is written as `<path>.part` first and renamed when the transfer is complete.
  - `iobroker`: `target` is `<metaId>/<path>` in the ioBroker file storage, e.g. `0_userdata.0/reports/` or
    `0_userdata.0/reports/today.pdf`. A target ending with `/`, or only the metaId, keeps the Drive file name. This
    works in Docker and with several hosts; files below `0_userdata.0` can be opened in the admin under "Files". The
    file is held in memory during the transfer.

**Callback result:** `{ id, name, mimeType, path, size, storage }` (`path` is the written file, `size` in bytes), or
`{ error }`.

## Javascript

```javascript
sendTo('google-drive.0', 'download', { fileId: '1AbC', target: '0_userdata.0/google-drive/', storage: 'iobroker' }, result => {
    if (result.error) {
        log(result.error, 'error');
        return;
    }
    log(`Saved ${result.path}`);
});

// on the host
sendTo('google-drive.0', 'download', { fileId: '1AbC', target: '/opt/iobroker/downloads/' });
```
