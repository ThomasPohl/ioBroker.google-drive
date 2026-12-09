import { expect } from 'chai';
import sinon from 'sinon';
import { handleGetInfo, handleList, handleSearch } from '../../../src/lib/messageHandlers/fileHandlers';

describe('fileHandlers', () => {
    let drive: any;
    let log: any;

    beforeEach(() => {
        drive = {
            list: sinon.stub().resolves({ files: [] }),
            search: sinon.stub().resolves({ files: [] }),
            getInfo: sinon.stub().resolves({ id: 'f' }),
        };
        log = { debug: sinon.spy(), error: sinon.spy(), warn: sinon.spy(), info: sinon.spy() };
    });

    it('handleList forwards folder, alias and paging', async () => {
        const result = await handleList(drive, log, {
            message: { folder: 'f1', alias: 'a', pageSize: '20', pageToken: 't', includeTrashed: true },
        });
        expect(drive.list.firstCall.args).to.deep.equal([
            'f1',
            'a',
            { pageSize: 20, pageToken: 't', includeTrashed: true },
        ]);
        expect(result).to.deep.equal({ files: [] });
    });

    it('handleList works with an empty message (default folder)', async () => {
        await handleList(drive, log, { message: {} });
        expect(drive.list.firstCall.args).to.deep.equal([
            undefined,
            undefined,
            { pageSize: undefined, pageToken: undefined, includeTrashed: false },
        ]);
    });

    it('handleList rejects an invalid pageSize', async () => {
        await expect(handleList(drive, log, { message: { pageSize: 5000 } })).to.be.rejectedWith(
            'Invalid parameter pageSize',
        );
        expect(drive.list.called).to.be.false;
    });

    it('handleSearch forwards the criteria', async () => {
        await handleSearch(drive, log, { message: { name: 'report', mimeType: 'application/pdf', pageSize: 5 } });
        expect(drive.search.firstCall.args[0]).to.include({ name: 'report', mimeType: 'application/pdf', pageSize: 5 });
    });

    it('handleSearch rejects a search without criteria', async () => {
        await expect(handleSearch(drive, log, { message: { pageSize: 5 } })).to.be.rejectedWith(
            'Missing parameters for search',
        );
        expect(drive.search.called).to.be.false;
    });

    it('handleGetInfo forwards the fileId', async () => {
        expect(await handleGetInfo(drive, log, { message: { fileId: 'f' } })).to.deep.equal({ id: 'f' });
        expect(drive.getInfo.calledWith('f')).to.be.true;
    });

    it('handleGetInfo rejects a missing fileId', async () => {
        await expect(handleGetInfo(drive, log, { message: {} })).to.be.rejectedWith('Missing parameters for getInfo');
    });
});
