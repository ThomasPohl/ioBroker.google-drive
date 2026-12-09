# Download a file

➡️ See the [sendTo API documentation](../sendTo-API.md) for general usage and all available commands.

`download` saves a binary file (PDF, image, CSV, ZIP, ...) from Google Drive on the ioBroker host. Google Docs,
Sheets and Slides files have no binary content; use [export](export.md) for them.

Used API endpoint: https://developers.google.com/workspace/drive/api/reference/rest/v3/files/get with `alt=media`

Parameters:
- `fileId`: file ID or URL.
- `target`: path on the host. An existing directory, or a path ending with `/`, keeps the Drive file name. Missing
  directories are created; an existing file is overwritten.

The file is written as `<path>.part` first and renamed when the transfer is complete.

**Callback result:** `{ id, name, mimeType, path, size }` (`path` is the written file, `size` in bytes), or
`{ error }`.

## Javascript

```javascript
sendTo('google-drive.0', 'download', { fileId: '1AbC', target: '/opt/iobroker/iobroker-data/files/0_userdata.0/' }, result => {
    if (result.error) {
        log(result.error, 'error');
        return;
    }
    log(`Saved ${result.path}`);
});
```
