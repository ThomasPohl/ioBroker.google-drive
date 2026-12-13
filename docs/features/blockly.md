# Blockly

The adapter adds blocks to the "Sendto" category of the javascript adapter:

| Block | Command | Fields |
|-------|---------|--------|
| Google Drive: list folder | [list](list.md) | folder as alias or folder ID/URL (empty = default folder) |
| Google Drive: download file | [download](download.md) | file ID or URL, target, storage |
| Google Drive: export file | [export](export.md) | file ID or URL, format, target, storage |
| Google Drive: upload file | [upload](upload.md) | source, storage, name in Drive, folder, overwrite |

Storage defaults to **ioBroker files** in the blocks: the target (or source) is written as `<metaId>/<path>`, e.g.
`0_userdata.0/google-drive/`. Choose "host file system" for a path on the ioBroker host.

Every block has a "then" section. It runs when the command succeeded; the answer of the adapter is available there
as variable `result` (create a Blockly variable named `result` to use it). Errors are written to the log.

The generated code is a plain `sendTo` call with the payload documented in the [sendTo API](../sendTo-API.md).
