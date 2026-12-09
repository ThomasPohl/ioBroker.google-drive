import { expect } from 'chai';
import sinon from 'sinon';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { DriveUtils, resolveExportFormat, resolveTargetPath } from '../../src/lib/drive';

describe('DriveUtils', () => {
    let config: any;
    let log: any;
    let utils: DriveUtils;
    let driveStub: any;
    let tmpDir: string;

    beforeEach(() => {
        config = {
            serviceAccountEmail: 'sa@example.com',
            privateKey: 'key',
            readOnly: false,
            folders: [
                { alias: 'reports', folderId: 'folderReports', isDefault: true },
                { alias: 'photos', folderId: 'https://drive.google.com/drive/folders/folderPhotos', isDefault: false },
            ],
        };
        log = { debug: sinon.spy(), error: sinon.spy(), warn: sinon.spy(), info: sinon.spy() };
        utils = new DriveUtils(config, log);
        driveStub = {
            about: { get: sinon.stub().resolves({ data: { user: { emailAddress: 'sa@example.com' } } }) },
            files: {
                list: sinon.stub().resolves({ data: { files: [] } }),
                get: sinon.stub(),
                export: sinon.stub(),
                create: sinon.stub().resolves({ data: { id: 'new', name: 'a.txt', webViewLink: 'link' } }),
                update: sinon.stub().resolves({ data: { id: 'old', name: 'a.txt' } }),
            },
        };
        sinon.stub(utils, 'init' as any).returns(driveStub);
        tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gdrive-test-'));
    });

    afterEach(() => {
        sinon.restore();
        fs.rmSync(tmpDir, { recursive: true, force: true });
    });

    describe('resolveFolderId', () => {
        it('prefers an explicit folder ID or URL', () => {
            expect(utils.resolveFolderId('explicit', 'photos')).to.equal('explicit');
            expect(utils.resolveFolderId('https://drive.google.com/drive/folders/fromUrl')).to.equal('fromUrl');
        });

        it('resolves an alias, also when the configured ID is a URL', () => {
            expect(utils.resolveFolderId(null, 'photos')).to.equal('folderPhotos');
        });

        it('uses the default folder without folder and alias', () => {
            expect(utils.resolveFolderId()).to.equal('folderReports');
        });

        it('throws for an unknown alias', () => {
            expect(() => utils.resolveFolderId(null, 'nope')).to.throw('No folder configured for alias nope');
        });

        it('throws without default folder', () => {
            config.folders = [];
            expect(() => utils.resolveFolderId()).to.throw('No folder given and no default folder configured');
        });
    });

    it('checkConnection returns the email address from about.get', async () => {
        expect(await utils.checkConnection()).to.equal('sa@example.com');
        expect(driveStub.about.get.firstCall.args[0]).to.deep.equal({ fields: 'user(emailAddress)' });
    });

    it('checkConnection wraps Google errors', async () => {
        driveStub.about.get.rejects(new Error('invalid_grant'));
        await expect(utils.checkConnection()).to.be.rejectedWith('Cannot connect to Google Drive: invalid_grant');
    });

    describe('list', () => {
        it('queries the children of the folder and maps the files', async () => {
            driveStub.files.list.resolves({
                data: {
                    nextPageToken: 'next',
                    files: [
                        { id: 'f1', name: 'Sub', mimeType: 'application/vnd.google-apps.folder' },
                        { id: 'f2', name: 'a.pdf', mimeType: 'application/pdf', size: '42', trashed: false },
                    ],
                },
            });
            const result = await utils.list(null, 'photos', { pageSize: 10 });
            const params = driveStub.files.list.firstCall.args[0];
            expect(params.q).to.equal("'folderPhotos' in parents and trashed = false");
            expect(params.pageSize).to.equal(10);
            expect(params.supportsAllDrives).to.be.true;
            expect(params.includeItemsFromAllDrives).to.be.true;
            expect(result.nextPageToken).to.equal('next');
            expect(result.files[0]).to.deep.equal({
                id: 'f1',
                name: 'Sub',
                mimeType: 'application/vnd.google-apps.folder',
                isFolder: true,
            });
            expect(result.files[1].size).to.equal(42);
            expect(result.files[1].isFolder).to.be.false;
        });

        it('includes trashed files on request and omits an empty nextPageToken', async () => {
            const result = await utils.list('folderX', null, { includeTrashed: true });
            expect(driveStub.files.list.firstCall.args[0].q).to.equal("'folderX' in parents");
            expect(driveStub.files.list.firstCall.args[0].pageSize).to.equal(100);
            expect(result).to.deep.equal({ files: [] });
        });

        it('wraps Google errors', async () => {
            driveStub.files.list.rejects(new Error('File not found: folderX'));
            await expect(utils.list('folderX')).to.be.rejectedWith(
                'Error while listing folder: File not found: folderX',
            );
        });
    });

    describe('search', () => {
        it('combines all criteria and escapes values', async () => {
            await utils.search({
                name: "Tom's",
                mimeType: 'application/pdf',
                modifiedAfter: '2026-12-01T00:00:00Z',
                alias: 'reports',
                query: 'starred = true',
            });
            expect(driveStub.files.list.firstCall.args[0].q).to.equal(
                "name contains 'Tom\\'s' and mimeType = 'application/pdf' and modifiedTime > '2026-12-01T00:00:00.000Z'" +
                    " and 'folderReports' in parents and (starred = true) and trashed = false",
            );
        });

        it('does not restrict to the default folder without folder and alias', async () => {
            await utils.search({ name: 'x' });
            expect(driveStub.files.list.firstCall.args[0].q).to.equal("name contains 'x' and trashed = false");
        });

        it('rejects an invalid date', async () => {
            await expect(utils.search({ modifiedAfter: 'yesterday' })).to.be.rejectedWith(
                'Invalid parameter modifiedAfter: yesterday',
            );
        });
    });

    it('getInfo accepts a URL and requests supportsAllDrives', async () => {
        driveStub.files.get.resolves({
            data: { id: 'doc', name: 'Doc', mimeType: 'application/vnd.google-apps.document' },
        });
        const info = await utils.getInfo('https://docs.google.com/document/d/doc/edit');
        expect(driveStub.files.get.firstCall.args[0].fileId).to.equal('doc');
        expect(driveStub.files.get.firstCall.args[0].supportsAllDrives).to.be.true;
        expect(info.name).to.equal('Doc');
    });

    describe('download', () => {
        it('writes the file into a target directory under its Drive name', async () => {
            driveStub.files.get
                .onFirstCall()
                .resolves({ data: { id: 'f2', name: 'report.pdf', mimeType: 'application/pdf', size: '5' } });
            driveStub.files.get.onSecondCall().resolves({ data: Readable.from([Buffer.from('hello')]) });
            const result = await utils.download('f2', tmpDir);
            const expectedPath = path.join(tmpDir, 'report.pdf');
            expect(result).to.deep.equal({
                id: 'f2',
                name: 'report.pdf',
                mimeType: 'application/pdf',
                path: expectedPath,
                size: 5,
            });
            expect(fs.readFileSync(expectedPath, 'utf8')).to.equal('hello');
            expect(fs.existsSync(`${expectedPath}.part`)).to.be.false;
            expect(driveStub.files.get.secondCall.args[0]).to.deep.equal({
                fileId: 'f2',
                alt: 'media',
                supportsAllDrives: true,
            });
            expect(driveStub.files.get.secondCall.args[1]).to.deep.equal({ responseType: 'stream' });
        });

        it('creates missing directories for a file target', async () => {
            driveStub.files.get.onFirstCall().resolves({ data: { id: 'f2', name: 'x.csv', mimeType: 'text/csv' } });
            driveStub.files.get.onSecondCall().resolves({ data: Readable.from([Buffer.from('a;b')]) });
            const target = path.join(tmpDir, 'sub', 'dir', 'renamed.csv');
            const result = await utils.download('f2', target);
            expect(result.path).to.equal(target);
            expect(fs.readFileSync(target, 'utf8')).to.equal('a;b');
        });

        it('rejects Google Docs files with a hint to export', async () => {
            driveStub.files.get.resolves({
                data: { id: 'd', name: 'Notes', mimeType: 'application/vnd.google-apps.document' },
            });
            await expect(utils.download('d', tmpDir)).to.be.rejectedWith(
                'Notes is a Google Docs file; use export instead',
            );
        });

        it('rejects folders', async () => {
            driveStub.files.get.resolves({
                data: { id: 'f', name: 'Sub', mimeType: 'application/vnd.google-apps.folder' },
            });
            await expect(utils.download('f', tmpDir)).to.be.rejectedWith('Sub is a folder and cannot be downloaded');
        });
    });

    describe('exportFile', () => {
        it('exports a Google Sheets file as csv into a directory', async () => {
            driveStub.files.get.resolves({
                data: { id: 's', name: 'Energy 2026', mimeType: 'application/vnd.google-apps.spreadsheet' },
            });
            driveStub.files.export.resolves({ data: Readable.from([Buffer.from('a,b\n1,2\n')]) });
            const result = await utils.exportFile('s', 'csv', `${tmpDir}/`);
            expect(driveStub.files.export.firstCall.args[0]).to.deep.equal({ fileId: 's', mimeType: 'text/csv' });
            expect(result.path).to.equal(path.join(tmpDir, 'Energy 2026.csv'));
            expect(result.mimeType).to.equal('text/csv');
            expect(result.size).to.equal(8);
        });

        it('rejects binary files with a hint to download', async () => {
            driveStub.files.get.resolves({ data: { id: 'p', name: 'a.pdf', mimeType: 'application/pdf' } });
            await expect(utils.exportFile('p', 'pdf', tmpDir)).to.be.rejectedWith(
                'a.pdf is not a Google Docs, Sheets, Slides or Drawings file; use download instead',
            );
        });

        it('rejects an unknown format before calling Google', async () => {
            await expect(utils.exportFile('s', 'xyz', tmpDir)).to.be.rejectedWith('Unknown export format xyz');
            expect(driveStub.files.get.called).to.be.false;
        });

        it('removes the partial file when the export fails', async () => {
            driveStub.files.get.resolves({
                data: { id: 's', name: 'Big', mimeType: 'application/vnd.google-apps.spreadsheet' },
            });
            const broken = new Readable({
                read() {
                    this.push('partial');
                    this.destroy(new Error('connection reset'));
                },
            });
            driveStub.files.export.resolves({ data: broken });
            await expect(utils.exportFile('s', 'pdf', tmpDir)).to.be.rejectedWith(
                'Error while exporting file: connection reset',
            );
            expect(fs.readdirSync(tmpDir)).to.deep.equal([]);
        });

        it('wraps Google export errors', async () => {
            driveStub.files.get.resolves({
                data: { id: 's', name: 'Big', mimeType: 'application/vnd.google-apps.spreadsheet' },
            });
            driveStub.files.export.rejects(new Error('This file is too large to be exported.'));
            await expect(utils.exportFile('s', 'pdf', tmpDir)).to.be.rejectedWith(
                'Error while exporting file: This file is too large to be exported.',
            );
        });
    });

    describe('upload', () => {
        const source = '/opt/iobroker/a.txt';
        let streamStub: any;

        beforeEach(() => {
            // The stubbed Drive client never reads the stream, so no real file is opened
            streamStub = { destroy: sinon.spy() };
            sinon.stub(fs, 'createReadStream').returns(streamStub);
        });

        it('creates a new file in the default folder under the source name', async () => {
            const result = await utils.upload(source);
            const params = driveStub.files.create.firstCall.args[0];
            expect(params.requestBody).to.deep.equal({ name: 'a.txt', parents: ['folderReports'] });
            expect(params.media).to.deep.equal({ mimeType: 'application/octet-stream', body: streamStub });
            expect(params.supportsAllDrives).to.be.true;
            expect(driveStub.files.list.called).to.be.false;
            expect(result).to.deep.equal({ id: 'new', name: 'a.txt', webViewLink: 'link', updated: false });
        });

        it('overwrites an existing file with the same name', async () => {
            driveStub.files.list.resolves({ data: { files: [{ id: 'old' }] } });
            const result = await utils.upload(source, { overwrite: true, alias: 'photos', mimeType: 'text/plain' });
            expect(driveStub.files.list.firstCall.args[0].q).to.equal(
                "'folderPhotos' in parents and name = 'a.txt' and trashed = false",
            );
            expect(driveStub.files.update.firstCall.args[0].fileId).to.equal('old');
            expect(driveStub.files.update.firstCall.args[0].media.mimeType).to.equal('text/plain');
            expect(driveStub.files.create.called).to.be.false;
            expect(result).to.deep.equal({ id: 'old', name: 'a.txt', updated: true });
        });

        it('creates a file when overwrite finds nothing', async () => {
            await utils.upload(source, { overwrite: true, name: 'b.txt', folder: 'folderX' });
            expect(driveStub.files.create.firstCall.args[0].requestBody).to.deep.equal({
                name: 'b.txt',
                parents: ['folderX'],
            });
        });

        it('wraps the storage quota error', async () => {
            driveStub.files.create.rejects(new Error('Service Accounts do not have storage quota.'));
            await expect(utils.upload(source)).to.be.rejectedWith(
                'Error while uploading file: Service Accounts do not have storage quota.',
            );
            expect(streamStub.destroy.calledOnce).to.be.true;
        });
    });
});

describe('resolveExportFormat', () => {
    it('knows format keys, jpeg and a leading dot', () => {
        expect(resolveExportFormat('PDF').mimeType).to.equal('application/pdf');
        expect(resolveExportFormat('jpeg').extension).to.equal('jpg');
        expect(resolveExportFormat('.xlsx').extension).to.equal('xlsx');
    });

    it('accepts MIME types', () => {
        expect(resolveExportFormat('text/csv')).to.deep.equal({ mimeType: 'text/csv', extension: 'csv' });
        expect(resolveExportFormat('application/x-custom')).to.deep.equal({
            mimeType: 'application/x-custom',
            extension: '',
        });
    });
});

describe('resolveTargetPath', () => {
    it('appends the file name to a path ending with a separator', () => {
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gdrive-target-'));
        const target = path.join(dir, 'new') + path.sep;
        expect(resolveTargetPath(target, 'x.pdf')).to.equal(path.join(dir, 'new', 'x.pdf'));
        expect(fs.statSync(path.join(dir, 'new')).isDirectory()).to.be.true;
        fs.rmSync(dir, { recursive: true, force: true });
    });
});
