# List a folder

➡️ See the [sendTo API documentation](../sendTo-API.md) for general usage and all available commands.

`list` returns the direct children (files and folders) of a folder, folders first, then sorted by name. Trashed files
are left out unless `includeTrashed` is `true`.

Used API endpoint: https://developers.google.com/workspace/drive/api/reference/rest/v3/files/list

Parameters:
- `folder` (optional): folder ID or URL.
- `alias` (optional): alias of a configured folder, used when `folder` is empty.
- Without both, the default folder is used.
- `pageSize` (optional): 1 to 1000, default 100.
- `pageToken` (optional): the `nextPageToken` of the previous answer.
- `includeTrashed` (optional): `true` to include trashed files.

**Callback result:** `{ files: [file, ...], nextPageToken? }` (see the file object in the
[sendTo API](../sendTo-API.md#file-object)), or `{ error }`.

## Javascript

```javascript
sendTo('google-drive.0', 'list', { alias: 'reports' }, result => {
    if (result.error) {
        log(result.error, 'error');
        return;
    }
    for (const file of result.files) {
        log(`${file.isFolder ? '[folder] ' : ''}${file.name} ${file.id}`);
    }
});
```
