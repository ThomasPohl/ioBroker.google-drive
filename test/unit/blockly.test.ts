import { expect } from 'chai';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

/**
 * Loads admin/blockly.js with a minimal Blockly stand-in, as the javascript adapter does in the browser.
 *
 * @param instances
 */
function loadBlockly(instances?: string[]): any {
    const Blockly: any = {
        Words: {},
        Sendto: { blocks: {}, HUE: 330 },
        Blocks: {},
        JavaScript: {
            ORDER_ATOMIC: 0,
            forBlock: {},
            valueToCode: (block: any, name: string) => block.values[name] ?? '',
            statementToCode: (block: any, name: string) => block.statements?.[name] ?? '',
        },
        FieldDropdown: class {
            public constructor(public options: string[][]) {}
        },
        FieldCheckbox: class {
            public constructor(public value: string) {}
        },
    };
    const code = fs.readFileSync(path.join(__dirname, '../../admin/blockly.js'), 'utf8');
    vm.runInNewContext(code, { Blockly, main: instances ? { instances } : undefined });
    return Blockly;
}

function fakeBlock(
    fields: Record<string, string>,
    values: Record<string, string>,
    statements?: Record<string, string>,
): any {
    return { getFieldValue: (name: string) => fields[name], values, statements };
}

/**
 * Runs generated code with a sendTo stub and returns the call.
 *
 * @param code
 * @param answer
 */
function runGenerated(code: string, answer: any = { ok: true }): { args: any[]; logs: any[][]; done: any[] } {
    const call: { args: any[]; logs: any[][]; done: any[] } = { args: [], logs: [], done: [] };
    vm.runInNewContext(code, {
        sendTo: (...args: any[]) => {
            call.args = args;
            args[3](answer);
        },
        log: (...args: any[]) => call.logs.push(args),
        done: (value: any) => call.done.push(value),
    });
    return call;
}

describe('Blockly', () => {
    const types = ['google_drive_list', 'google_drive_download', 'google_drive_export', 'google_drive_upload'];

    it('registers toolbox XML, block and generator for every block', () => {
        const Blockly = loadBlockly();
        for (const type of types) {
            expect(Blockly.Sendto.blocks[type]).to.include(`type="${type}"`);
            expect(Blockly.Blocks[type].init).to.be.a('function');
            expect(Blockly.JavaScript[type]).to.be.a('function');
            expect(Blockly.JavaScript.forBlock[type]).to.equal(Blockly.JavaScript[type]);
            expect(Blockly.Words[type].de).to.be.a('string');
        }
    });

    it('builds every block and offers the installed instances', () => {
        const Blockly = loadBlockly(['system.adapter.google-drive.1', 'system.adapter.javascript.0']);
        for (const type of types) {
            const inputs: any[] = [];
            const fieldHolder = (): any => {
                const input: any = { fields: [] };
                input.appendField = (field: any, name?: string) => {
                    input.fields.push({ field, name });
                    return input;
                };
                inputs.push(input);
                return input;
            };
            const block: any = {
                appendDummyInput: fieldHolder,
                appendValueInput: fieldHolder,
                appendStatementInput: fieldHolder,
                setInputsInline: () => undefined,
                setPreviousStatement: () => undefined,
                setNextStatement: () => undefined,
                setColour: () => undefined,
                setTooltip: () => undefined,
                setHelpUrl: () => undefined,
            };
            Blockly.Blocks[type].init.call(block);
            const instance = inputs[0].fields.find((f: any) => f.name === 'INSTANCE');
            expect(instance.field.options).to.deep.equal([['google-drive.1', '.1']]);
        }
    });

    it('list generates sendTo with alias and runs the then branch', () => {
        const Blockly = loadBlockly();
        const code = Blockly.JavaScript.google_drive_list(
            fakeBlock(
                { INSTANCE: '.0', FOLDER_TYPE: 'alias' },
                { FOLDER: "'scans'" },
                { STATEMENT: '  done(result);\n' },
            ),
        );
        const call = runGenerated(code, { files: [] });
        expect(call.args.slice(0, 3)).to.deep.equal(['google-drive.0', 'list', { alias: 'scans' }]);
        expect(call.done).to.deep.equal([{ files: [] }]);
    });

    it('list with an empty folder uses the default folder', () => {
        const Blockly = loadBlockly();
        const code = Blockly.JavaScript.google_drive_list(fakeBlock({ INSTANCE: '.0', FOLDER_TYPE: 'folder' }, {}));
        const call = runGenerated(code);
        expect(JSON.parse(JSON.stringify(call.args[2]))).to.deep.equal({});
    });

    it('download generates the public payload and logs errors', () => {
        const Blockly = loadBlockly();
        const code = Blockly.JavaScript.google_drive_download(
            fakeBlock(
                { INSTANCE: '.1', STORAGE: 'iobroker' },
                { FILE_ID: "'abc'", TARGET: "'0_userdata.0/google-drive/'" },
                { STATEMENT: '  done(result);\n' },
            ),
        );
        const call = runGenerated(code, { error: 'File not found' });
        expect(call.args.slice(0, 3)).to.deep.equal([
            'google-drive.1',
            'download',
            { fileId: 'abc', target: '0_userdata.0/google-drive/', storage: 'iobroker' },
        ]);
        expect(call.logs).to.deep.equal([['google-drive download: File not found', 'error']]);
        expect(call.done).to.deep.equal([]);
    });

    it('export generates format and storage host', () => {
        const Blockly = loadBlockly();
        const code = Blockly.JavaScript.google_drive_export(
            fakeBlock({ INSTANCE: '.0', STORAGE: 'host', FORMAT: 'csv' }, { FILE_ID: "'s'", TARGET: "'/tmp/'" }),
        );
        expect(runGenerated(code).args[2]).to.deep.equal({
            fileId: 's',
            format: 'csv',
            target: '/tmp/',
            storage: 'host',
        });
    });

    it('upload generates source, storage, name, folder and overwrite', () => {
        const Blockly = loadBlockly();
        const code = Blockly.JavaScript.google_drive_upload(
            fakeBlock(
                { INSTANCE: '.0', STORAGE: 'iobroker', FOLDER_TYPE: 'folder', OVERWRITE: 'TRUE' },
                { SOURCE: "'0_userdata.0/a.csv'", NAME: "''", FOLDER: "'folderX'" },
            ),
        );
        const payload = JSON.parse(JSON.stringify(runGenerated(code).args[2]));
        expect(payload).to.deep.equal({
            source: '0_userdata.0/a.csv',
            storage: 'iobroker',
            folder: 'folderX',
            overwrite: true,
        });
    });
});
