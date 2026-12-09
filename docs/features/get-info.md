# Get file information

➡️ See the [sendTo API documentation](../sendTo-API.md) for general usage and all available commands.

`getInfo` reads the metadata of one file or folder.

Used API endpoint: https://developers.google.com/workspace/drive/api/reference/rest/v3/files/get

Parameters:
- `fileId`: file or folder ID, or a Drive/Docs URL.

**Callback result:** the [file object](../sendTo-API.md#file-object), or `{ error }`.

## Javascript

```javascript
sendTo('google-drive.0', 'getInfo', { fileId: 'https://docs.google.com/spreadsheets/d/1AbC/edit' }, info => {
    if (info.error) {
        log(info.error, 'error');
        return;
    }
    log(`${info.name} was changed at ${info.modifiedTime}`);
});
```
