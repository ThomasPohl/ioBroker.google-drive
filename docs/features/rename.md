# Rename a file or folder

➡️ See the [sendTo API documentation](../sendTo-API.md) for general usage and all available commands.

`rename` gives a file or folder a new name. ID and link stay the same. This command changes Google Drive; it is
rejected when the instance is set to read only.

Used API endpoint: https://developers.google.com/workspace/drive/api/reference/rest/v3/files/update

Parameters:
- `fileId`: file or folder ID, or a URL.
- `name`: the new name, including the extension for binary files.

**Callback result:** the [file object](../sendTo-API.md#file-object) with the new name, or `{ error }`.

## Javascript

```javascript
sendTo('google-drive.0', 'rename', { fileId: '1AbC', name: 'invoice-2026-12.pdf' }, file => {
    if (file.error) {
        log(file.error, 'error');
    }
});
```
