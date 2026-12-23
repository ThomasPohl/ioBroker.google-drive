# Move a file or folder

➡️ See the [sendTo API documentation](../sendTo-API.md) for general usage and all available commands.

`move` puts a file or folder into another folder and removes it from its current parent folders. This command
changes Google Drive; it is rejected when the instance is set to read only.

Used API endpoints: https://developers.google.com/workspace/drive/api/reference/rest/v3/files/get (current parents) and
https://developers.google.com/workspace/drive/api/reference/rest/v3/files/update with `addParents` / `removeParents`

Parameters:
- `fileId`: file or folder ID, or a URL.
- `folder` / `alias`: target folder. One of them is **required**; unlike other commands, `move` does not fall back to
  the default folder, so a missing parameter cannot move a file by accident.

Moving between a shared drive and a personal My Drive, or between two shared drives, needs the matching permissions
in both places (Google rule).

**Callback result:** the [file object](../sendTo-API.md#file-object) with the new `parents`, or `{ error }`.

## Javascript

```javascript
sendTo('google-drive.0', 'move', { fileId: '1AbC', alias: 'archive' }, file => {
    if (file.error) {
        log(file.error, 'error');
        return;
    }
    log(`${file.name} is now in ${file.parents.join(', ')}`);
});
```
