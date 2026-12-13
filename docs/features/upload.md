# Upload a file

➡️ See the [sendTo API documentation](../sendTo-API.md) for general usage and all available commands.

`upload` copies a file of the ioBroker host or of the ioBroker file storage into a Google Drive folder. This command changes Google Drive; it is
rejected when the instance is set to read only.

Used API endpoints: https://developers.google.com/workspace/drive/api/reference/rest/v3/files/create and, with
`overwrite`, https://developers.google.com/workspace/drive/api/reference/rest/v3/files/update

Parameters:
- `source`: the file to upload; see `storage`.
- `storage` (optional): `host` (default, `source` is a path on the host) or `iobroker` (`source` is
  `<metaId>/<path>` in the ioBroker file storage, e.g. `0_userdata.0/reports/energy.csv`).
- `name` (optional): file name in Drive; default is the file name of `source`.
- `folder` / `alias` (optional): target folder; without both, the default folder is used.
- `mimeType` (optional): MIME type of the content; default `application/octet-stream`.
- `overwrite` (optional): `true` replaces the content of an existing file with the same name in the folder (the file
  keeps its ID and link). Without it, every call creates a new file, even with the same name.

The names `target` (for `name`) and `parentFolder` (for `folder`) of the google-spreadsheet `upload` command are
accepted too.

**Storage:** a service account has no storage quota. Upload only works into a folder of a **shared drive**; a folder
in a personal My Drive answers "Service Accounts do not have storage quota".

**Callback result:** `{ id, name, webViewLink?, updated }` (`updated` is `true` when an existing file was
overwritten), or `{ error }`.

## Javascript

```javascript
sendTo('google-drive.0', 'upload', { source: '/opt/iobroker/exports/energy.csv', alias: 'reports', overwrite: true }, result => {
    if (result.error) {
        log(result.error, 'error');
        return;
    }
    log(`Uploaded: ${result.webViewLink}`);
});
```
