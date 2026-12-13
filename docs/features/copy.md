# Copy a file

➡️ See the [sendTo API documentation](../sendTo-API.md) for general usage and all available commands.

`copy` creates a copy of a file. Google Drive cannot copy folders. This command changes Google Drive; it is rejected
when the instance is set to read only.

Used API endpoint: https://developers.google.com/workspace/drive/api/reference/rest/v3/files/copy

Parameters:
- `fileId`: file ID or URL.
- `name` (optional): name of the copy; without it Google names it "Copy of &lt;name&gt;".
- `folder` / `alias` (optional): target folder. Without both, the copy stays in the folder of the original (the
  default folder is **not** used).

A copy of a Google Docs, Sheets or Slides file is a good start for a document from a template.

**Storage:** the copy belongs to the service account, so like [upload](upload.md) this works only in a **shared
drive**.

**Callback result:** the [file object](../sendTo-API.md#file-object) of the copy, or `{ error }`.

## Javascript

```javascript
sendTo('google-drive.0', 'copy', { fileId: '1Template', name: 'Protocol 2026-12-13', alias: 'protocols' }, copy => {
    if (copy.error) {
        log(copy.error, 'error');
        return;
    }
    log(`New document: ${copy.webViewLink}`);
});
```
