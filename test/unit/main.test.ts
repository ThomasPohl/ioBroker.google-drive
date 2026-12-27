import { expect } from 'chai';
import sinon from 'sinon';
import { GoogleDrive } from '../../src/main';
import { DriveUtils } from '../../src/lib/drive';
import { COMMAND_REGISTRY } from '../../src/lib/commandRegistry';
import { COMMANDS, HELP } from '../../src/lib/help';

describe('GoogleDrive adapter', () => {
    let log: any;

    // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
    function createInstance(config: Record<string, any> = {}, drive: any = {}) {
        const instance = Object.create(GoogleDrive.prototype);
        instance.log = log;
        instance.config = { serviceAccountEmail: 'sa', privateKey: 'key', readOnly: false, folders: [], ...config };
        instance.drive = drive;
        instance.setState = sinon.stub().resolves();
        instance.sendTo = sinon.stub();
        instance.name = 'google-drive';
        instance.instance = 0;
        instance.namespace = 'google-drive.0';
        instance.extendObject = sinon.stub().resolves();
        instance.getAdapterObjectsAsync = sinon.stub().resolves({});
        instance.delObjectAsync = sinon.stub().resolves();
        instance.watchTargets = [];
        instance.googleConnected = false;
        instance.setTimeout = sinon.stub().returns({ timer: 1 });
        instance.clearTimeout = sinon.stub();
        return instance;
    }

    const flush = (): Promise<void> => new Promise(resolve => setImmediate(resolve));

    beforeEach(() => {
        log = { debug: sinon.spy(), error: sinon.spy(), warn: sinon.spy(), info: sinon.spy() };
    });

    afterEach(() => sinon.restore());

    it('answers help without configuration and without message', () => {
        const instance = createInstance({ privateKey: '' });
        instance.onMessage({ command: 'help', from: 'system.adapter.javascript.0', callback: { id: 1 } });
        expect(instance.sendTo.firstCall.args[2]).to.deep.equal({ help: HELP, commands: COMMANDS });
    });

    it('lists every registered command in COMMANDS and HELP', () => {
        const names = COMMANDS.map(c => c.command);
        for (const command of Object.keys(COMMAND_REGISTRY)) {
            expect(names).to.include(command);
            expect(HELP).to.include(`- ${command} {`);
        }
        expect(COMMANDS.find(c => c.command === 'upload')!.write).to.be.true;
        expect(COMMANDS.find(c => c.command === 'download')!.write).to.be.false;
    });

    it('warns on an unknown command', () => {
        const instance = createInstance();
        instance.onMessage({ command: 'unknown', message: {}, from: '', callback: undefined });
        expect(log.warn.calledWithMatch('unknown command')).to.be.true;
    });

    it('answers unknown commands and inherited property names with {error}', () => {
        const instance = createInstance();
        for (const command of ['lst', 'constructor', 'toString', '__proto__']) {
            instance.onMessage({ command, message: {}, from: 'js', callback: { id: 1 } });
            expect(instance.sendTo.lastCall.args[2]).to.deep.equal({ error: `Unknown command: ${command}` });
        }
        expect(instance.sendTo.callCount).to.equal(4);
    });

    it('checks the connection after a failed command', async () => {
        const drive = {
            getInfo: sinon.stub().rejects(new Error('offline')),
            checkConnection: sinon.stub().resolves('sa'),
        };
        const instance = createInstance({}, drive);
        instance.googleConnected = true;
        const send = async (): Promise<void> => {
            instance.onMessage({ command: 'getInfo', message: { fileId: 'f' }, from: 'js', callback: { id: 1 } });
            await flush();
        };
        await send();
        expect(drive.checkConnection.calledOnce).to.be.true;
        expect(instance.setState.called).to.be.false;
        drive.checkConnection.rejects(new Error('offline'));
        await send();
        expect(instance.setState.calledOnceWith('info.connection', false, true)).to.be.true;
        expect(instance.setTimeout.calledOnce).to.be.true;
    });

    it('dispatches a command and returns the result', async () => {
        const drive = { getInfo: sinon.stub().resolves({ id: 'f', name: 'a' }) };
        const instance = createInstance({}, drive);
        instance.onMessage({ command: 'getInfo', message: { fileId: 'f' }, from: 'js', callback: { id: 1 } });
        await flush();
        expect(instance.sendTo.firstCall.args).to.deep.equal(['js', 'getInfo', { id: 'f', name: 'a' }, { id: 1 }]);
    });

    it('accepts a command without message object', async () => {
        const drive = { list: sinon.stub().resolves({ files: [] }) };
        const instance = createInstance({}, drive);
        instance.onMessage({ command: 'list', from: 'js', callback: { id: 1 } });
        await flush();
        expect(drive.list.calledOnce).to.be.true;
        expect(instance.sendTo.firstCall.args[2]).to.deep.equal({ files: [] });
    });

    it('returns errors as {error}', async () => {
        const drive = { getInfo: sinon.stub().rejects(new Error('File not found: f')) };
        const instance = createInstance({}, drive);
        instance.onMessage({ command: 'getInfo', message: { fileId: 'f' }, from: 'js', callback: { id: 1 } });
        await flush();
        expect(instance.sendTo.firstCall.args[2]).to.deep.equal({ error: 'File not found: f' });
        expect(log.error.called).to.be.true;
    });

    it('rejects write commands in read-only mode without calling Google', () => {
        const drive = { upload: sinon.stub().resolves({}) };
        const instance = createInstance({ readOnly: true }, drive);
        instance.onMessage({ command: 'upload', message: { source: '/a' }, from: 'js', callback: { id: 1 } });
        expect(drive.upload.called).to.be.false;
        expect(instance.sendTo.firstCall.args[2]).to.deep.equal({
            error: 'upload is not allowed: the instance is set to read only',
        });
    });

    it('sets info.connection when Google accepts the credentials', async () => {
        const instance = createInstance();
        const checkStub = sinon.stub().resolves('sa');
        // onReady creates its own DriveUtils; stub its prototype
        sinon.stub(DriveUtils.prototype, 'checkConnection').callsFake(checkStub);
        await instance.onReady();
        expect(instance.setState.lastCall.args).to.deep.equal(['info.connection', true, true]);
    });

    it('keeps info.connection false when the check fails', async () => {
        const instance = createInstance();
        sinon
            .stub(DriveUtils.prototype, 'checkConnection')
            .rejects(new Error('Cannot connect to Google Drive: invalid_grant'));
        await instance.onReady();
        expect(instance.setState.calledWith('info.connection', true, true)).to.be.false;
        expect(log.error.calledWith('Cannot connect to Google Drive: invalid_grant')).to.be.true;
    });

    it('retries the connection with a growing delay and starts the watch once', async () => {
        const instance = createInstance({ folders: [{ alias: 'scans', folderId: 'x', watch: true }] });
        const check = sinon.stub(DriveUtils.prototype, 'checkConnection').rejects(new Error('offline'));
        sinon.stub(DriveUtils.prototype, 'getStartPageToken').resolves('1');
        sinon.stub(DriveUtils.prototype, 'listAll').resolves([]);
        await instance.onReady();
        for (let i = 0; i < 3; i++) {
            instance.setTimeout.lastCall.args[0]();
            await flush();
        }
        const delays = instance.setTimeout.getCalls().map((c: any) => c.args[1]);
        expect(delays).to.deep.equal([60_000, 120_000, 240_000, 300_000]);
        expect(log.error.calledOnce).to.be.true;
        check.resolves('sa');
        instance.setTimeout.lastCall.args[0]();
        await flush();
        expect(instance.setState.calledWith('info.connection', true, true)).to.be.true;
        expect(instance.setState.calledWith('folders.scans.fileCount', 0, true)).to.be.true;
        const watcher = instance.watcher;
        await instance.connect();
        expect(instance.watcher).to.equal(watcher);
    });

    it('warns and stays disconnected without credentials', async () => {
        const instance = createInstance({ privateKey: '' });
        await instance.onReady();
        expect(instance.setState.calledOnceWith('info.connection', false, true)).to.be.true;
        expect(log.warn.calledWithMatch('not configured')).to.be.true;
    });

    it('calls the unload callback', () => {
        const instance = createInstance();
        const callback = sinon.spy();
        instance.onUnload(callback);
        expect(callback.calledOnce).to.be.true;
    });

    it('rejects every write command in read-only mode', () => {
        const instance = createInstance({ readOnly: true }, {});
        for (const command of ['createFolder', 'rename', 'move', 'copy', 'trash']) {
            instance.onMessage({ command, message: { fileId: 'f', name: 'n' }, from: 'js', callback: { id: 1 } });
            expect(instance.sendTo.lastCall.args[2]).to.deep.equal({
                error: `${command} is not allowed: the instance is set to read only`,
            });
        }
    });

    describe('folder watch', () => {
        const watchConfig = {
            pollInterval: 2,
            folders: [
                { alias: 'scans', folderId: 'folderScans', watch: true },
                { alias: 'reports', folderId: 'folderReports' },
            ],
        };

        it('creates the states of watched folders and deletes those of folders no longer watched', async () => {
            const instance = createInstance(watchConfig);
            instance.getAdapterObjectsAsync.resolves({
                'google-drive.0.info.connection': {},
                'google-drive.0.folders.scans': {},
                'google-drive.0.folders.scans.fileCount': {},
                'google-drive.0.folders.old': {},
                'google-drive.0.folders.old.fileCount': {},
            });
            sinon.stub(DriveUtils.prototype, 'checkConnection').rejects(new Error('offline'));
            await instance.onReady();
            const created = instance.extendObject.getCalls().map((c: any) => c.args[0]);
            expect(created).to.deep.equal([
                'folders.scans',
                'folders.scans.fileCount',
                'folders.scans.lastChange',
                'folders.scans.newFiles',
            ]);
            expect(instance.extendObject.firstCall.args[1].native).to.deep.equal({ folderId: 'folderScans' });
            const deleted = instance.delObjectAsync.getCalls().map((c: any) => c.args[0]);
            expect(deleted).to.deep.equal(['google-drive.0.folders.old', 'google-drive.0.folders.old.fileCount']);
            // no connection: no polling, only the next connection attempt is scheduled
            expect(instance.watcher).to.be.undefined;
            expect(instance.setTimeout.calledOnce).to.be.true;
        });

        it('keeps states with custom settings of folders no longer watched', async () => {
            const instance = createInstance();
            instance.getAdapterObjectsAsync.resolves({
                'google-drive.0.folders.old': { common: {} },
                'google-drive.0.folders.old.fileCount': { common: { custom: { 'history.0': { enabled: true } } } },
                'google-drive.0.folders.old.newFiles': { common: { custom: {} } },
            });
            await instance.syncWatchObjects([]);
            const deleted = instance.delObjectAsync.getCalls().map((c: any) => c.args[0]);
            expect(deleted).to.deep.equal(['google-drive.0.folders.old.newFiles']);
            expect(log.warn.calledOnceWithMatch('folders.old.fileCount')).to.be.true;
        });

        it('sets info.connection to false when polling fails because Google is unreachable', async () => {
            const instance = createInstance(watchConfig);
            const check = sinon.stub(DriveUtils.prototype, 'checkConnection').resolves('sa');
            const token = sinon.stub(DriveUtils.prototype, 'getStartPageToken').rejects(new Error('not found'));
            await instance.onReady();
            // only the poll failed, the connection check still works
            expect(instance.setState.lastCall.args).to.deep.equal(['info.connection', true, true]);
            token.rejects(new Error('offline'));
            check.rejects(new Error('offline'));
            await instance.pollFolders(120_000);
            expect(instance.setState.lastCall.args).to.deep.equal(['info.connection', false, true]);
        });

        it('polls after a successful connection and schedules the next poll', async () => {
            const instance = createInstance(watchConfig);
            sinon.stub(DriveUtils.prototype, 'checkConnection').resolves('sa');
            sinon.stub(DriveUtils.prototype, 'getStartPageToken').resolves('1');
            sinon.stub(DriveUtils.prototype, 'listAll').resolves([{ id: 'a' } as any, { id: 'b' } as any]);
            await instance.onReady();
            expect(instance.setState.calledWith('folders.scans.fileCount', 2, true)).to.be.true;
            expect(instance.setTimeout.firstCall.args[1]).to.equal(120_000);
            instance.onUnload(() => undefined);
            expect(instance.clearTimeout.calledOnce).to.be.true;
        });
    });
});
