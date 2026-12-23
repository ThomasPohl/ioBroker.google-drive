import { expect } from 'chai';
import sinon from 'sinon';
import {
    handleCopy,
    handleCreateFolder,
    handleMove,
    handleRename,
    handleTrash,
} from '../../../src/lib/messageHandlers/folderHandlers';

describe('folderHandlers', () => {
    let drive: any;
    let log: any;

    beforeEach(() => {
        drive = {
            createFolder: sinon.stub().resolves({ id: 'n' }),
            rename: sinon.stub().resolves({ id: 'f' }),
            move: sinon.stub().resolves({ id: 'f' }),
            copy: sinon.stub().resolves({ id: 'c' }),
            trash: sinon.stub().resolves({ id: 'f', trashed: true }),
        };
        log = { debug: sinon.spy(), error: sinon.spy(), warn: sinon.spy(), info: sinon.spy() };
    });

    it('handleCreateFolder forwards name, folder and alias', async () => {
        expect(await handleCreateFolder(drive, log, { message: { name: 'New', alias: 'a' } })).to.deep.equal({
            id: 'n',
        });
        expect(drive.createFolder.firstCall.args).to.deep.equal(['New', undefined, 'a']);
    });

    it('handleCreateFolder rejects a missing name', async () => {
        await expect(handleCreateFolder(drive, log, { message: {} })).to.be.rejectedWith(
            'Missing parameters for createFolder',
        );
        expect(log.error.calledWith("Missing parameters for createFolder: 'name'")).to.be.true;
    });

    it('handleRename forwards fileId and name', async () => {
        await handleRename(drive, log, { message: { fileId: 'f', name: 'b.pdf' } });
        expect(drive.rename.firstCall.args).to.deep.equal(['f', 'b.pdf']);
    });

    it('handleRename rejects a missing name', async () => {
        await expect(handleRename(drive, log, { message: { fileId: 'f' } })).to.be.rejectedWith(
            'Missing parameters for rename',
        );
    });

    it('handleMove forwards folder and alias', async () => {
        await handleMove(drive, log, { message: { fileId: 'f', folder: 'x' } });
        expect(drive.move.firstCall.args).to.deep.equal(['f', 'x', undefined]);
    });

    it('handleMove requires folder or alias', async () => {
        await expect(handleMove(drive, log, { message: { fileId: 'f' } })).to.be.rejectedWith(
            'Missing parameters for move',
        );
        expect(drive.move.called).to.be.false;
    });

    it('handleCopy forwards the options', async () => {
        await handleCopy(drive, log, { message: { fileId: 'f', name: 'Kopie', alias: 'a' } });
        expect(drive.copy.firstCall.args).to.deep.equal(['f', { name: 'Kopie', folder: undefined, alias: 'a' }]);
    });

    it('handleCopy rejects a missing fileId', async () => {
        await expect(handleCopy(drive, log, { message: {} })).to.be.rejectedWith('Missing parameters for copy');
    });

    it('handleTrash forwards fileId', async () => {
        await handleTrash(drive, log, { message: { fileId: 'f' } });
        expect(drive.trash.firstCall.args).to.deep.equal(['f']);
    });

    it('handleTrash rejects a missing fileId', async () => {
        await expect(handleTrash(drive, log, { message: {} })).to.be.rejectedWith('Missing parameters for trash');
    });
});
