# sendTo API for ioBroker.google-drive

The adapter **google-drive** is used through `sendTo`. The `command` selects the operation, the message object carries
its parameters, and the optional callback receives the result.

## Usage

```js
sendTo('google-drive.<instance>', <command>, <message>[, callback]);
```

- `<instance>`: the instance number, e.g. `0`
- `<command>`: one of the commands below
- `<message>`: an object with the parameters of the command
- `[callback]` (optional): receives the result or `{ error }`

## Supported commands

| Command    | Description                                        | Parameters                                                                                 | Callback result on success |
|------------|----------------------------------------------------|--------------------------------------------------------------------------------------------|----------------------------|
| `list`     | List the direct children of a folder               | `folder?`, `alias?`, `pageSize?`, `pageToken?`, `includeTrashed?`                          | `{ files, nextPageToken? }` |
| `search`   | Search files                                       | `name?`, `mimeType?`, `modifiedAfter?`, `folder?`, `alias?`, `query?`, `pageSize?`, `pageToken?`, `includeTrashed?` (at least one criterion) | `{ files, nextPageToken? }` |
| `getInfo`  | Read the metadata of a file or folder              | `fileId`                                                                                   | file object                |
| `download` | Save a binary file on the host or in the ioBroker file storage | `fileId`, `target`, `storage?`                                                 | `{ id, name, mimeType, path, size, storage }` |
| `export`   | Convert a Google Docs/Sheets/Slides/Drawings file and save it | `fileId`, `format`, `target`, `storage?`                                        | `{ id, name, mimeType, path, size, storage }` |
| `upload`   | Upload a file of the host or the ioBroker file storage into a folder | `source`, `name?`, `folder?`, `alias?`, `mimeType?`, `overwrite?`, `storage?` | `{ id, name, webViewLink?, updated }` |
| `createFolder` | Create a folder                                | `name`, `folder?`, `alias?`                                                                | file object                |
| `rename`   | Rename a file or folder                            | `fileId`, `name`                                                                           | file object                |
| `move`     | Move a file or folder into another folder          | `fileId`, `folder` or `alias` (required)                                                   | file object                |
| `copy`     | Copy a file                                        | `fileId`, `name?`, `folder?`, `alias?`                                                     | file object of the copy    |
| `trash`    | Move a file or folder to the trash                 | `fileId`                                                                                   | file object (`trashed: true`) |
| `help`     | Describe all commands for AI agents                | none (`{}`)                                                                                | `{ help, commands }`       |

On failure, every command calls the callback with `{ error: string }`; an unknown command does so too. Check
`result.error` first.

`upload`, `createFolder`, `rename`, `move`, `copy` and `trash` change Google Drive. When the instance is set to
**read only**, they answer `{ error: '<command> is not allowed: the instance is set to read only' }`.

## Common parameters

- `fileId`, `folder`: an ID or a Google Drive URL that contains it (`.../folders/<id>`, `.../d/<id>/...`, `?id=<id>`).
- Folder selection for `list`, `upload` and `createFolder`: `folder` wins; otherwise `alias` selects a configured
  folder; otherwise the default folder is used. An unknown alias is an error. `search` and `copy` only use a folder
  when `folder` or `alias` is given; `move` requires one of them.
- `storage` selects what `target` (download, export) and `source` (upload) mean:
  - `host` (default): a path on the ioBroker host. A `target` that is an existing directory or ends with `/` keeps the
    Drive file name (for `export` with the format as extension). The file is written as `<path>.part` first and
    renamed when complete.
  - `iobroker`: `<metaId>/<path>` in the ioBroker file storage, e.g. `0_userdata.0/reports/energy.pdf`. A `target`
    ending with `/`, or only the metaId, keeps the Drive file name. The metaId must exist (`0_userdata.0` always
    does). Works in Docker and with several hosts.

  Missing directories are created; an existing file is overwritten.
- All requests set `supportsAllDrives`, so files in shared drives work.
- Requests time out after 30 seconds; the transfer of file content (`download`, `export`, `upload`) after one hour.

## File object

`list`, `search` and `getInfo` describe files like this:

```js
{
    id: '1AbC...',
    name: 'report.pdf',
    mimeType: 'application/pdf',
    isFolder: false,
    size: 48213,                // missing for Google Docs/Sheets/Slides files and folders
    createdTime: '2026-12-01T08:00:00.000Z',
    modifiedTime: '2026-12-08T17:12:03.000Z',
    parents: ['1Folder...'],
    webViewLink: 'https://drive.google.com/file/d/1AbC.../view',
    md5Checksum: '...',         // binary files only
    trashed: false,
    driveId: '0A...',           // shared drives only
}
```

## Feature pages

- [list](features/list.md)
- [search](features/search.md)
- [getInfo](features/get-info.md)
- [download](features/download.md)
- [export](features/export.md)
- [upload](features/upload.md)
- [createFolder](features/create-folder.md)
- [rename](features/rename.md)
- [move](features/move.md)
- [copy](features/copy.md)
- [trash](features/trash.md)
- [help](features/help.md)

Without `sendTo`: [folder watch states](features/folder-watch.md) and [Blockly blocks](features/blockly.md).
