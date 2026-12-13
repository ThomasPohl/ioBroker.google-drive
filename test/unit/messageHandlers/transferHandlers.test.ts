import { expect } from 'chai';
import sinon from 'sinon';
import fs from 'node:fs';
import { handleDownload, handleExport, handleUpload } from '../../../src/lib/messageHandlers/transferHandlers';

describe('transferHandlers', () => {
    let drive: any;
    let log: any;

    beforeEach(() => {
        drive = {
            download: sinon.stub().resolves({ path: '/tmp/a.pdf' }),
            exportFile: sinon.stub().resolves({ path: '/tmp/a.csv' }),
            upload: sinon.stub().resolves({ id: 'new', name: 'a.txt', updated: false }),
        };
        log = { debug: sinon.spy(), error: sinon.spy(), warn: sinon.spy(), info: sinon.spy() };
    });

    afterEach(() => sinon.restore());

    it('handleDownload forwards fileId and target', async () => {
        expect(await handleDownload(drive, log, { message: { fileId: 'f', target: '/tmp/' } })).to.deep.equal({
            path: '/tmp/a.pdf',
        });
        expect(drive.download.calledWith('f', '/tmp/', 'host')).to.be.true;
    });

    it('handleDownload forwards storage iobroker', async () => {
        await handleDownload(drive, log, { message: { fileId: 'f', target: '0_userdata.0/', storage: 'ioBroker' } });
        expect(drive.download.firstCall.args).to.deep.equal(['f', '0_userdata.0/', 'iobroker']);
    });

    it('handleDownload rejects an unknown storage', async () => {
        await expect(
            handleDownload(drive, log, { message: { fileId: 'f', target: 'x', storage: 'ftp' } }),
        ).to.be.rejectedWith('Invalid parameter storage: "ftp". Supported: host, iobroker');
        expect(drive.download.called).to.be.false;
    });

    it('handleDownload rejects missing parameters', async () => {
        await expect(handleDownload(drive, log, { message: { fileId: 'f' } })).to.be.rejectedWith(
            'Missing parameters for download',
        );
    });

    it('handleExport forwards fileId, format and target', async () => {
        await handleExport(drive, log, { message: { fileId: 'f', format: 'csv', target: '/tmp/' } });
        expect(drive.exportFile.calledWith('f', 'csv', '/tmp/', 'host')).to.be.true;
    });

    it('handleExport rejects missing parameters', async () => {
        await expect(handleExport(drive, log, { message: { fileId: 'f', target: '/tmp/' } })).to.be.rejectedWith(
            'Missing parameters for export',
        );
    });

    it('handleUpload forwards the options', async () => {
        sinon.stub(fs, 'statSync').returns({ isFile: () => true } as any);
        await handleUpload(drive, log, {
            message: {
                source: '/opt/a.txt',
                name: 'b.txt',
                folder: 'f1',
                alias: 'x',
                mimeType: 'text/plain',
                overwrite: true,
            },
        });
        expect(drive.upload.firstCall.args).to.deep.equal([
            '/opt/a.txt',
            { name: 'b.txt', folder: 'f1', alias: 'x', mimeType: 'text/plain', overwrite: true, storage: 'host' },
        ]);
    });

    it('handleUpload with storage iobroker does not check the host file system', async () => {
        const stat = sinon.stub(fs, 'statSync');
        await handleUpload(drive, log, { message: { source: '0_userdata.0/a.txt', storage: 'iobroker' } });
        expect(stat.called).to.be.false;
        expect(drive.upload.firstCall.args[1].storage).to.equal('iobroker');
    });

    it('handleUpload accepts the google-spreadsheet names target and parentFolder', async () => {
        sinon.stub(fs, 'statSync').returns({ isFile: () => true } as any);
        await handleUpload(drive, log, { message: { source: '/opt/a.txt', target: 'b.txt', parentFolder: 'f1' } });
        expect(drive.upload.firstCall.args[1]).to.include({ name: 'b.txt', folder: 'f1', overwrite: false });
    });

    it('handleUpload rejects a missing source file', async () => {
        await expect(handleUpload(drive, log, { message: { source: '/does/not/exist.csv' } })).to.be.rejectedWith(
            'Source file for upload not found: /does/not/exist.csv',
        );
        expect(drive.upload.called).to.be.false;
    });

    it('handleUpload rejects a missing source', async () => {
        await expect(handleUpload(drive, log, { message: {} })).to.be.rejectedWith('Missing parameters for upload');
    });
});
