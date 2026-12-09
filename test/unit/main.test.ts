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
});
