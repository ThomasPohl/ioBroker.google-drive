/* global Blockly, main, goog */
'use strict';

// Blockly blocks of ioBroker.google-drive for the javascript adapter. The generated code calls sendTo with exactly the
// payload documented in docs/sendTo-API.md. Inside "then" the answer of the adapter is available as variable result.

if (typeof goog !== 'undefined') {
    goog.provide('Blockly.JavaScript.Sendto');
    goog.require('Blockly.JavaScript');
}

(function () {
    Blockly.Words = Blockly.Words || {};
    Blockly.Sendto = Blockly.Sendto || { blocks: {} };
    Blockly.Sendto.blocks = Blockly.Sendto.blocks || {};

    Object.assign(Blockly.Words, {
        google_drive_list: { en: 'Google Drive: list folder', de: 'Google Drive: Ordner auflisten' },
        google_drive_list_tooltip: {
            en: 'Lists the files of a folder; result.files holds the file objects',
            de: 'Listet die Dateien eines Ordners; result.files enthält die Dateiobjekte',
        },
        google_drive_download: { en: 'Google Drive: download file', de: 'Google Drive: Datei herunterladen' },
        google_drive_download_tooltip: {
            en: 'Saves a binary file (PDF, image, CSV, ...) from Google Drive',
            de: 'Speichert eine Binärdatei (PDF, Bild, CSV, ...) aus Google Drive',
        },
        google_drive_export: { en: 'Google Drive: export file', de: 'Google Drive: Datei exportieren' },
        google_drive_export_tooltip: {
            en: 'Converts a Google Docs, Sheets or Slides file and saves it',
            de: 'Wandelt eine Google-Docs-, Sheets- oder Slides-Datei um und speichert sie',
        },
        google_drive_upload: { en: 'Google Drive: upload file', de: 'Google Drive: Datei hochladen' },
        google_drive_upload_tooltip: {
            en: 'Uploads a file into a folder (shared drives only)',
            de: 'Lädt eine Datei in einen Ordner hoch (nur geteilte Ablagen)',
        },
        google_drive_file_id: { en: 'file ID or URL', de: 'Datei-ID oder URL' },
        google_drive_folder: { en: 'folder', de: 'Ordner' },
        google_drive_folder_alias: { en: 'alias', de: 'Alias' },
        google_drive_folder_id: { en: 'folder ID or URL', de: 'Ordner-ID oder URL' },
        google_drive_target: { en: 'target', de: 'Ziel' },
        google_drive_source: { en: 'source', de: 'Quelle' },
        google_drive_name: { en: 'name in Drive (optional)', de: 'Name in Drive (optional)' },
        google_drive_format: { en: 'format', de: 'Format' },
        google_drive_overwrite: { en: 'overwrite', de: 'überschreiben' },
        google_drive_storage_iobroker: { en: 'ioBroker files', de: 'ioBroker-Dateien' },
        google_drive_storage_host: { en: 'host file system', de: 'Dateisystem des Hosts' },
        google_drive_then: { en: 'then (variable result)', de: 'dann (Variable result)' },
        google_drive_help: {
            en: 'https://github.com/ThomasPohl/ioBroker.google-drive/blob/main/docs/sendTo-API.md',
            de: 'https://github.com/ThomasPohl/ioBroker.google-drive/blob/main/docs/sendTo-API.md',
        },
    });

    const GOOGLE_DRIVE_EXPORT_FORMATS = [
        'pdf',
        'docx',
        'xlsx',
        'csv',
        'pptx',
        'txt',
        'odt',
        'ods',
        'html',
        'md',
        'png',
    ];

    function googleDriveTranslate(word) {
        if (typeof Blockly.Translate === 'function') {
            return Blockly.Translate(word);
        }
        const entry = Blockly.Words[word];
        return entry ? entry.en : word;
    }

    function googleDriveInstances() {
        const options = [];
        if (typeof main !== 'undefined' && main && main.instances) {
            for (const id of main.instances) {
                const match = /^system\.adapter\.google-drive\.(\d+)$/.exec(id);
                if (match) {
                    options.push([`google-drive.${match[1]}`, `.${match[1]}`]);
                }
            }
        }
        if (options.length === 0) {
            for (let i = 0; i <= 4; i++) {
                options.push([`google-drive.${i}`, `.${i}`]);
            }
        }
        return options;
    }

    function googleDriveText(value) {
        return `<shadow type="text"><field name="TEXT">${value}</field></shadow>`;
    }

    function googleDriveHeader(block, title) {
        block
            .appendDummyInput('INSTANCE')
            .appendField(googleDriveTranslate(title))
            .appendField(new Blockly.FieldDropdown(googleDriveInstances()), 'INSTANCE');
    }

    function googleDriveStorageInput(block, inputName, label) {
        block
            .appendValueInput(inputName)
            .appendField(googleDriveTranslate(label))
            .appendField(
                new Blockly.FieldDropdown([
                    [googleDriveTranslate('google_drive_storage_iobroker'), 'iobroker'],
                    [googleDriveTranslate('google_drive_storage_host'), 'host'],
                ]),
                'STORAGE',
            );
    }

    function googleDriveFolderInput(block) {
        block
            .appendValueInput('FOLDER')
            .appendField(googleDriveTranslate('google_drive_folder'))
            .appendField(
                new Blockly.FieldDropdown([
                    [googleDriveTranslate('google_drive_folder_alias'), 'alias'],
                    [googleDriveTranslate('google_drive_folder_id'), 'folder'],
                ]),
                'FOLDER_TYPE',
            );
    }

    function googleDriveFinish(block, type) {
        block.appendStatementInput('STATEMENT').appendField(googleDriveTranslate('google_drive_then'));
        block.setInputsInline(false);
        block.setPreviousStatement(true, null);
        block.setNextStatement(true, null);
        block.setColour(Blockly.Sendto.HUE);
        block.setTooltip(googleDriveTranslate(`${type}_tooltip`));
        block.setHelpUrl(googleDriveTranslate('google_drive_help'));
    }

    function googleDriveValue(block, name) {
        const generator = Blockly.JavaScript;
        const order = generator.ORDER_ATOMIC !== undefined ? generator.ORDER_ATOMIC : 0;
        return generator.valueToCode(block, name, order) || "''";
    }

    function googleDriveFolderPart(block) {
        const type = block.getFieldValue('FOLDER_TYPE') === 'folder' ? 'folder' : 'alias';
        return `${type}: ${googleDriveValue(block, 'FOLDER')} || undefined`;
    }

    function googleDriveCode(block, command, parts) {
        const instance = block.getFieldValue('INSTANCE') || '.0';
        const statement = Blockly.JavaScript.statementToCode(block, 'STATEMENT');
        let code = `sendTo('google-drive${instance}', '${command}', { ${parts.join(', ')} }, function (result) {\n`;
        code += `    if (result && result.error) {\n`;
        code += `        log('google-drive ${command}: ' + result.error, 'error');\n`;
        code += `    }`;
        if (statement) {
            code += ` else {\n${statement}    }`;
        }
        code += `\n});\n`;
        return code;
    }

    function googleDriveRegister(type, xml, init, generate) {
        Blockly.Sendto.blocks[type] = xml;
        Blockly.Blocks[type] = { init };
        Blockly.JavaScript[type] = generate;
        if (Blockly.JavaScript.forBlock) {
            Blockly.JavaScript.forBlock[type] = generate;
        }
    }

    // --- list ---
    googleDriveRegister(
        'google_drive_list',
        `<block type="google_drive_list"><value name="FOLDER">${googleDriveText('')}</value></block>`,
        function () {
            googleDriveHeader(this, 'google_drive_list');
            googleDriveFolderInput(this);
            googleDriveFinish(this, 'google_drive_list');
        },
        function (block) {
            return googleDriveCode(block, 'list', [googleDriveFolderPart(block)]);
        },
    );

    // --- download ---
    googleDriveRegister(
        'google_drive_download',
        '<block type="google_drive_download">' +
            `<value name="FILE_ID">${googleDriveText('')}</value>` +
            `<value name="TARGET">${googleDriveText('0_userdata.0/google-drive/')}</value>` +
            '</block>',
        function () {
            googleDriveHeader(this, 'google_drive_download');
            this.appendValueInput('FILE_ID').appendField(googleDriveTranslate('google_drive_file_id'));
            googleDriveStorageInput(this, 'TARGET', 'google_drive_target');
            googleDriveFinish(this, 'google_drive_download');
        },
        function (block) {
            return googleDriveCode(block, 'download', [
                `fileId: ${googleDriveValue(block, 'FILE_ID')}`,
                `target: ${googleDriveValue(block, 'TARGET')}`,
                `storage: '${block.getFieldValue('STORAGE') === 'host' ? 'host' : 'iobroker'}'`,
            ]);
        },
    );

    // --- export ---
    googleDriveRegister(
        'google_drive_export',
        '<block type="google_drive_export">' +
            `<value name="FILE_ID">${googleDriveText('')}</value>` +
            `<value name="TARGET">${googleDriveText('0_userdata.0/google-drive/')}</value>` +
            '</block>',
        function () {
            googleDriveHeader(this, 'google_drive_export');
            this.appendValueInput('FILE_ID').appendField(googleDriveTranslate('google_drive_file_id'));
            this.appendDummyInput('FORMAT_INPUT')
                .appendField(googleDriveTranslate('google_drive_format'))
                .appendField(new Blockly.FieldDropdown(GOOGLE_DRIVE_EXPORT_FORMATS.map(f => [f, f])), 'FORMAT');
            googleDriveStorageInput(this, 'TARGET', 'google_drive_target');
            googleDriveFinish(this, 'google_drive_export');
        },
        function (block) {
            const format = block.getFieldValue('FORMAT');
            return googleDriveCode(block, 'export', [
                `fileId: ${googleDriveValue(block, 'FILE_ID')}`,
                `format: '${GOOGLE_DRIVE_EXPORT_FORMATS.includes(format) ? format : 'pdf'}'`,
                `target: ${googleDriveValue(block, 'TARGET')}`,
                `storage: '${block.getFieldValue('STORAGE') === 'host' ? 'host' : 'iobroker'}'`,
            ]);
        },
    );

    // --- upload ---
    googleDriveRegister(
        'google_drive_upload',
        '<block type="google_drive_upload">' +
            `<value name="SOURCE">${googleDriveText('0_userdata.0/google-drive/report.pdf')}</value>` +
            `<value name="NAME">${googleDriveText('')}</value>` +
            `<value name="FOLDER">${googleDriveText('')}</value>` +
            '</block>',
        function () {
            googleDriveHeader(this, 'google_drive_upload');
            googleDriveStorageInput(this, 'SOURCE', 'google_drive_source');
            this.appendValueInput('NAME').appendField(googleDriveTranslate('google_drive_name'));
            googleDriveFolderInput(this);
            this.appendDummyInput('OVERWRITE_INPUT')
                .appendField(googleDriveTranslate('google_drive_overwrite'))
                .appendField(new Blockly.FieldCheckbox('FALSE'), 'OVERWRITE');
            googleDriveFinish(this, 'google_drive_upload');
        },
        function (block) {
            return googleDriveCode(block, 'upload', [
                `source: ${googleDriveValue(block, 'SOURCE')}`,
                `storage: '${block.getFieldValue('STORAGE') === 'host' ? 'host' : 'iobroker'}'`,
                `name: ${googleDriveValue(block, 'NAME')} || undefined`,
                googleDriveFolderPart(block),
                `overwrite: ${block.getFieldValue('OVERWRITE') === 'TRUE'}`,
            ]);
        },
    );
})();
