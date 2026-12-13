# Create a folder

➡️ See the [sendTo API documentation](../sendTo-API.md) for general usage and all available commands.

`createFolder` creates a folder in Google Drive. This command changes Google Drive; it is rejected when the instance
is set to read only.

Used API endpoint: https://developers.google.com/workspace/drive/api/reference/rest/v3/files/create

Parameters:
- `name`: name of the new folder.
- `folder` / `alias` (optional): parent folder; without both, the default folder is used.

Google Drive allows several folders with the same name in one parent. `createFolder` always creates a new one; use
[search](search.md) with `mimeType: 'application/vnd.google-apps.folder'` first if it may already exist.

**Storage:** like [upload](upload.md), this works only in a **shared drive**.

**Callback result:** the [file object](../sendTo-API.md#file-object) of the new folder, or `{ error }`.

## Javascript

```javascript
const month = new Date().toISOString().substring(0, 7);
sendTo('google-drive.0', 'createFolder', { name: month, alias: 'reports' }, folder => {
    if (folder.error) {
        log(folder.error, 'error');
        return;
    }
    log(`Created ${folder.name} (${folder.id})`);
});
```
