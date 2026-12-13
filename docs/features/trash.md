# Move to the trash

➡️ See the [sendTo API documentation](../sendTo-API.md) for general usage and all available commands.

`trash` moves a file or folder to the trash. Google deletes it for good after 30 days; until then it can be restored
in Google Drive. A folder takes its content with it. This command changes Google Drive; it is rejected when the
instance is set to read only.

Used API endpoint: https://developers.google.com/workspace/drive/api/reference/rest/v3/files/update with
`trashed: true`

Parameters:
- `fileId`: file or folder ID, or a URL.

In a shared drive, trashing needs the role "Content manager" or higher.

**Callback result:** the [file object](../sendTo-API.md#file-object) with `trashed: true`, or `{ error }`.

## Javascript

```javascript
// Trash PDFs older than 90 days in the folder "scans"
const limit = Date.now() - 90 * 24 * 3600 * 1000;
sendTo('google-drive.0', 'list', { alias: 'scans' }, result => {
    if (result.error) {
        log(result.error, 'error');
        return;
    }
    for (const file of result.files) {
        if (file.mimeType === 'application/pdf' && new Date(file.modifiedTime).getTime() < limit) {
            sendTo('google-drive.0', 'trash', { fileId: file.id });
        }
    }
});
```
