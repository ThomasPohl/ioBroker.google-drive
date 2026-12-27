import { expect } from 'chai';
import sinon from 'sinon';
import { buildWatchTargets, FolderWatcher, pollIntervalMs, toStateKey } from '../../src/lib/folderWatcher';

describe('folderWatcher', () => {
    let log: any;

    beforeEach(() => {
        log = { debug: sinon.spy(), error: sinon.spy(), warn: sinon.spy(), info: sinon.spy() };
    });

    afterEach(() => sinon.restore());

    it('toStateKey keeps letters, digits, _ and - only', () => {
        expect(toStateKey('Rechnungen 2026')).to.equal('Rechnungen_2026');
        expect(toStateKey('Büro.scans')).to.equal('Büro_scans');
        expect(toStateKey(' ..')).to.equal('');
    });

    it('buildWatchTargets takes watched folders, keys by alias or ID, skips duplicates', () => {
        const targets = buildWatchTargets(
            {
                folders: [
                    { alias: 'scans', folderId: 'https://drive.google.com/drive/folders/idScans', watch: true },
                    { alias: '', folderId: 'idNoAlias', watch: true },
                    { alias: 'reports', folderId: 'idReports' },
                    { alias: 'scans', folderId: 'idOther', watch: true },
                    { alias: 'Scans', folderId: 'idCase', watch: true },
                ],
            },
            log,
        );
        expect(targets).to.deep.equal([
            { key: 'scans', folderId: 'idScans', alias: 'scans' },
            { key: 'idNoAlias', folderId: 'idNoAlias', alias: '' },
        ]);
        expect(log.warn.calledTwice).to.be.true;
    });

    it('pollIntervalMs has a default and a minimum', () => {
        expect(pollIntervalMs(undefined)).to.equal(300_000);
        expect(pollIntervalMs(10)).to.equal(600_000);
        expect(pollIntervalMs(0.2)).to.equal(60_000);
        expect(pollIntervalMs('abc')).to.equal(300_000);
        expect(pollIntervalMs(40_000)).to.equal(86_400_000);
    });

    describe('FolderWatcher', () => {
        let drive: any;
        let states: Record<string, any>;
        let watcher: FolderWatcher;
        const writeState = (id: string, value: any): Promise<void> => {
            states[id] = value;
            return Promise.resolve();
        };

        beforeEach(() => {
            states = {};
            drive = {
                getStartPageToken: sinon.stub().resolves('t1'),
                listChanges: sinon.stub().resolves({ changes: [], newStartPageToken: 't2' }),
                listAll: sinon.stub().resolves([{ id: 'a', name: 'a.pdf' }]),
            };
            watcher = new FolderWatcher(
                drive,
                log,
                [
                    { key: 'scans', folderId: 'fs', alias: 'scans' },
                    { key: 'other', folderId: 'fo', alias: 'other' },
                ],
                writeState,
                () => 1234,
            );
        });

        it('first poll takes a start token and sets fileCount without lastChange', async () => {
            await watcher.poll();
            expect(drive.getStartPageToken.calledOnce).to.be.true;
            expect(drive.listAll.callCount).to.equal(2);
            expect(states).to.deep.equal({ 'folders.scans.fileCount': 1, 'folders.other.fileCount': 1 });
        });

        it('lists only folders the changes feed mentions and reports new files', async () => {
            await watcher.poll();
            drive.listAll.resetHistory();
            drive.listChanges.resolves({
                changes: [{ fileId: 'b', parents: ['fs'] }],
                newStartPageToken: 't2',
            });
            drive.listAll.resolves([
                { id: 'a', name: 'a.pdf' },
                { id: 'b', name: 'b.pdf' },
            ]);
            await watcher.poll();
            expect(drive.listChanges.firstCall.args[0]).to.equal('t1');
            expect(drive.listAll.calledOnceWith('fs')).to.be.true;
            expect(states['folders.scans.fileCount']).to.equal(2);
            expect(states['folders.scans.lastChange']).to.equal(1234);
            expect(JSON.parse(states['folders.scans.newFiles'])).to.deep.equal([{ id: 'b', name: 'b.pdf' }]);
            expect(states['folders.other.lastChange']).to.be.undefined;

            await watcher.poll();
            expect(drive.listChanges.secondCall.args[0]).to.equal('t2');
        });

        it('notices a file that left the folder (known ID, new parents elsewhere)', async () => {
            await watcher.poll();
            drive.listChanges.resolves({ changes: [{ fileId: 'a', parents: ['elsewhere'] }], newStartPageToken: 't2' });
            drive.listAll.withArgs('fs').resolves([]);
            drive.listAll.withArgs('fo').resolves([{ id: 'a', name: 'a.pdf' }]);
            await watcher.poll();
            expect(states['folders.scans.fileCount']).to.equal(0);
            expect(states['folders.scans.lastChange']).to.equal(1234);
            expect(states['folders.scans.newFiles']).to.be.undefined;
        });

        it('starts over after an error and keeps the snapshot', async () => {
            await watcher.poll();
            drive.listChanges.rejects(new Error('Invalid Value'));
            await watcher.poll();
            expect(log.warn.calledWithMatch('Folder watch failed: Invalid Value')).to.be.true;

            drive.listAll.withArgs('fs').resolves([
                { id: 'a', name: 'a.pdf' },
                { id: 'c', name: 'c.pdf' },
            ]);
            await watcher.poll();
            expect(drive.getStartPageToken.calledTwice).to.be.true;
            expect(JSON.parse(states['folders.scans.newFiles'])).to.deep.equal([{ id: 'c', name: 'c.pdf' }]);
            // unchanged folder after restart: no lastChange
            expect(states['folders.other.lastChange']).to.be.undefined;
        });

        it('does nothing without targets', async () => {
            const empty = new FolderWatcher(drive, log, [], writeState);
            await empty.poll();
            expect(drive.getStartPageToken.called).to.be.false;
        });
    });
});
