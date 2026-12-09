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
| `download` | Save a binary file on the ioBroker host            | `fileId`, `target`                                                                         | `{ id, name, mimeType, path, size }` |
| `export`   | Convert a Google Docs/Sheets/Slides/Drawings file and save it on the host | `fileId`, `format`, `target`                                        | `{ id, name, mimeType, path, size }` |
| `upload`   | Upload a file of the host into a folder            | `source`, `name?`, `folder?`, `alias?`, `mimeType?`, `overwrite?`                          | `{ id, name, webViewLink?, updated }` |
| `help`     | Describe all commands for AI agents                | none (`{}`)                                                                                | `{ help, commands }`       |

On failure, every command calls the callback with `{ error: string }`. Check `result.error` first.

`upload` changes Google Drive. When the instance is set to **read only**, it answers
`{ error: 'upload is not allowed: the instance is set to read only' }`.

## Common parameters

- `fileId`, `folder`: an ID or a Google Drive URL that contains it (`.../folders/<id>`, `.../d/<id>/...`, `?id=<id>`).
- Folder selection for `list` and `upload`: `folder` wins; otherwise `alias` selects a configured folder; otherwise
  the default folder is used. An unknown alias is an error. `search` only restricts to a folder when `folder` or
  `alias` is given.
- `target`, `source`: paths on the ioBroker host. A `target` that is an existing directory or ends with `/` keeps the
  Drive file name (for `export` with the format as extension). Missing directories are created; an existing file is
  overwritten. The file is written as `<path>.part` first and renamed when complete.
- All requests set `supportsAllDrives`, so files in shared drives work.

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
- [help](features/help.md)
