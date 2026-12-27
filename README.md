![Logo](admin/google-drive.png)
# ioBroker.google-drive

[![GitHub license](https://img.shields.io/github/license/ThomasPohl/ioBroker.google-drive)](https://github.com/ThomasPohl/ioBroker.google-drive/blob/main/LICENSE)
[![NPM version](https://img.shields.io/npm/v/iobroker.google-drive.svg)](https://www.npmjs.com/package/iobroker.google-drive)
[![Test and Release](https://github.com/ThomasPohl/ioBroker.google-drive/actions/workflows/test-and-release.yml/badge.svg)](https://github.com/ThomasPohl/ioBroker.google-drive/actions/workflows/test-and-release.yml)

## google-drive adapter for ioBroker

This adapter lets scripts, Blockly and AI agents work with files in Google Drive: list folders, search files, read
file information, download files, export Google Docs, Sheets and Slides (e.g. as PDF or CSV), upload files, create
folders, rename, move, copy and trash files, and watch folders for new files. Files can be read from and written to
the ioBroker host or the ioBroker file storage. It authenticates with a Google Cloud service account.

Backups to Google Drive are covered by [ioBroker.backitup](https://github.com/simatec/ioBroker.backitup); this adapter
does not replace it.

## API

* [sendTo API documentation](docs/sendTo-API.md)

## Features

* [List a folder](docs/features/list.md)
* [Search files](docs/features/search.md)
* [Get file information](docs/features/get-info.md)
* [Download a file](docs/features/download.md)
* [Export Google Docs, Sheets and Slides](docs/features/export.md)
* [Upload a file](docs/features/upload.md)
* [Create a folder](docs/features/create-folder.md)
* [Rename](docs/features/rename.md), [move](docs/features/move.md), [copy](docs/features/copy.md) and
  [trash](docs/features/trash.md) files
* [Watch folders](docs/features/folder-watch.md) (states for new files)
* [Blockly blocks](docs/features/blockly.md)
* [Help for AI agents and script authors](docs/features/help.md)

## Usage

### Setup

#### Enable API access

1. Open the [Google Cloud Console](https://console.cloud.google.com/flows/enableapi?apiid=drive.googleapis.com).
2. Create or select a project.
3. Enable the Google Drive API for the project.

#### Create a service account

1. Open [IAM & Admin > Service accounts](https://console.cloud.google.com/iam-admin/serviceaccounts) in the Google
   Cloud Console and click "Create service account".
2. Enter a name and finish the dialog. The service account needs no project role for Google Drive.

#### Create the private key

1. Open the new service account and go to the "Keys" tab.
2. Click "Add key" > "Create new key", choose "JSON" and click "Create".
3. The key file is generated and downloaded automatically. Keep it safe: Google does not offer it for download again,
   and anyone who has it can access the folders shared with the service account.

The key file looks like this (shortened). The adapter needs the values of `client_email` and `private_key`:

```json
{
  "type": "service_account",
  "project_id": "my-project",
  "private_key": "-----BEGIN PRIVATE KEY-----\nEXAMPLEKEY...\n-----END PRIVATE KEY-----\n",
  "client_email": "iobroker@my-project.iam.gserviceaccount.com"
}
```

#### Share folders with the service account

The service account only sees files and folders that are shared with its email address (it looks like
`name@project.iam.gserviceaccount.com`):

1. Open the folder in Google Drive and click "Share".
2. Enter the email address of the service account.
3. Choose the permission and confirm:

   - **Viewer** is enough for `list`, `search`, `getInfo`, `download` and `export`.
   - **Editor** (or "Content manager" in a shared drive) is needed for `upload`, `createFolder`, `rename`, `move`,
     `copy` and `trash`.

**Storage:** a service account has no storage quota of its own. It can therefore only **upload**, **copy** and
**create folders** in a **shared drive** (available with Google Workspace). Uploading into a folder of a personal "My Drive" fails with
"Service Accounts do not have storage quota". Reading, downloading and exporting work with personal folders too.

#### Configure the adapter instance

- **Service account email** – the `client_email` from the key file.
- **Private key** – the `private_key` from the key file, without the surrounding quotes: from
  `-----BEGIN PRIVATE KEY-----` up to and including `-----END PRIVATE KEY-----`. Escaped `\n` line breaks are
  converted automatically. The key is stored encrypted.
- **Read only** – uses the `drive.readonly` scope and rejects all commands that change Google Drive.
- **Folders** – optional table of folders with an alias, so scripts can write `alias: 'reports'` instead of a folder
  ID. Mark at most one folder as default; it is used when a command names neither a folder nor an alias. Tick
  **Watch** to get the states `folders.<alias>.*` ([folder watch](docs/features/folder-watch.md)).
- **Poll interval (minutes)** – how often watched folders are checked; default 5.

![Settings with service account email and private key](docs/img/settings.png)

The folder ID is the last part of the folder URL: `https://drive.google.com/drive/folders/FOLDER_ID`. Commands also
accept the whole URL.

At start the adapter checks the credentials with Google and sets `info.connection` to `true` when they work. When
Google cannot be reached, it tries again after one minute, later every five minutes. When a command or the folder watch
fails, the adapter checks the connection again and updates `info.connection`.

### Scope

The adapter requests the `https://www.googleapis.com/auth/drive` scope (`drive.readonly` in read-only mode). The
narrower `drive.file` scope only covers files the adapter created itself, so folders that are merely shared with the
service account would answer "File not found".

### Messages for scripts and AI agents

`sendTo('google-drive.0', 'help', {})` answers `{ help, commands }`: `help` describes all commands with their
parameters and results in English, for AI agents (e.g. ioBroker.pi-agent) and script authors; `commands` lists every
command with `write` (`true` when it changes Google Drive). See [Help](docs/features/help.md).

```js
sendTo('google-drive.0', 'export', { fileId: 'SPREADSHEET_ID', format: 'pdf', target: '/opt/iobroker/exports/' }, result => {
    if (result.error) {
        log(result.error, 'error');
        return;
    }
    log(`Saved ${result.path} (${result.size} bytes)`);
});
```

## Troubleshooting

### File not found

The file or folder is not shared with the service account, or the ID is wrong. Share it with the service account
email address.

### Service Accounts do not have storage quota

The upload folder is in a personal "My Drive". Use a folder in a shared drive.

### error:0909006C:PEM routines:get_name:no start line

The private key was not copied completely. Copy the whole value of `private_key`, including the `BEGIN` and `END`
lines.

## Changelog
<!--
    Placeholder for the next version (at the beginning of the line):
    ### **WORK IN PROGRESS**
-->
### **WORK IN PROGRESS**
* (Thomas Pohl) Unknown commands are answered with `{ error }`; command names such as `constructor` no longer crash the instance
* (Thomas Pohl) Requests to Google have a timeout
* (Thomas Pohl) Replaced `googleapis` with the much smaller `@googleapis/drive`
* (Thomas Pohl) The adapter reconnects on its own, and `info.connection` follows the real connection
* (Thomas Pohl) States of folders that are no longer watched are kept when they have custom settings (e.g. history)
* (Thomas Pohl) Aliases of watched folders that differ only in upper and lower case are rejected; the poll interval is limited to 1440 minutes
* (Thomas Pohl) Added the objects `info` and `folders` and the missing translations of `info.connection`

### 0.1.0 (2026-12-26)
* (Thomas Pohl) Initial version: commands `help`, `list`, `search`, `getInfo`, `download`, `export` and `upload`
* (Thomas Pohl) Commands `createFolder`, `rename`, `move`, `copy` and `trash`
* (Thomas Pohl) `download`, `export` and `upload` can use the ioBroker file storage (`storage: 'iobroker'`)
* (Thomas Pohl) Folder watch with the states `folders.<alias>.fileCount`, `lastChange` and `newFiles`
* (Thomas Pohl) Blockly blocks for `list`, `download`, `export` and `upload`
* (Thomas Pohl) Setup guide describes how to create the private key, with a screenshot of the settings

[Older changes](CHANGELOG_OLD.md)

## License

Copyright (c) 2026 Thomas Pohl <post@thomaspohl.net>

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

    http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.

The full license text is in the [LICENSE](LICENSE) file.
