# Watch folders

The adapter can watch configured folders and keep states up to date, so scripts can react to new files (e.g. a
scanner that saves into a Drive folder).

## Settings

- In the **Folders** table, tick **Watch** for every folder to watch.
- **Poll interval (minutes)**: how often the adapter asks Google for changes. Default 5, minimum 1, maximum 1440.

Watching only reads, so it also works when the instance is set to read only and with folders in a personal My Drive.

## States

For each watched folder the adapter creates a channel `google-drive.0.folders.<key>`. The key is the alias, or the
folder ID when the folder has no alias; characters other than letters, digits, `_` and `-` become `_`. Channels of
folders that are no longer watched are deleted at start; states with custom settings (e.g. history) are kept with a
warning in the log, because the settings would be lost. Keys must differ in more than upper and lower case; otherwise
only the first folder is watched.

| State | Type | Content |
|-------|------|---------|
| `fileCount` | number | Number of direct children (files and folders, without trashed ones) |
| `lastChange` | number (ms) | Time of the last detected change: a file was added, removed or modified |
| `newFiles` | string (JSON) | Array of the [file objects](../sendTo-API.md#file-object) added at the last change that added files |

Only the direct children of the folder are watched, not subfolders. At start the adapter lists each folder once and
sets `fileCount`; `lastChange` and `newFiles` change only when something changes afterwards.

## How it works

Every interval the adapter reads the Drive changes feed
([changes.list](https://developers.google.com/workspace/drive/api/reference/rest/v3/changes/list)) once for all
folders. Only a folder that a change touches (a file whose parents include it, or a file that was in it) is listed
again; the new list is compared with the previous one. Push notifications are not used because they need a public
HTTPS address.

## Javascript

```javascript
on({ id: 'google-drive.0.folders.scans.newFiles', change: 'any' }, obj => {
    for (const file of JSON.parse(obj.state.val)) {
        if (file.mimeType === 'application/pdf') {
            sendTo('google-drive.0', 'download', { fileId: file.id, target: '0_userdata.0/scans/', storage: 'iobroker' });
        }
    }
});
```
