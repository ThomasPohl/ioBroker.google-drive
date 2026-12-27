import { expect } from 'chai';
import sinon from 'sinon';
import * as google from '@googleapis/drive';
import { GoogleClient, REQUEST_TIMEOUT_MS, SCOPE_DRIVE, SCOPE_DRIVE_READONLY } from '../../src/lib/googleClient';

describe('GoogleClient', () => {
    const config: any = { serviceAccountEmail: 'sa@example.com', privateKey: 'a\\nb', folders: [] };

    afterEach(() => sinon.restore());

    it('requests the drive scope by default', () => {
        const authStub = sinon.stub(google.auth, 'GoogleAuth').returns({} as any);
        sinon.stub(google, 'drive').returns({} as any);
        new GoogleClient(config).getDriveClient();
        expect(authStub.firstCall.args[0]!.scopes).to.deep.equal([SCOPE_DRIVE]);
        expect(authStub.firstCall.args[0]!.credentials.private_key).to.equal('a\nb');
    });

    it('requests the drive.readonly scope in read-only mode', () => {
        const authStub = sinon.stub(google.auth, 'GoogleAuth').returns({} as any);
        sinon.stub(google, 'drive').returns({} as any);
        new GoogleClient({ ...config, readOnly: true }).getDriveClient();
        expect(authStub.firstCall.args[0]!.scopes).to.deep.equal([SCOPE_DRIVE_READONLY]);
    });

    it('sets a timeout for Drive and token requests', () => {
        const authStub = sinon.stub(google.auth, 'GoogleAuth').returns({} as any);
        const driveStub: sinon.SinonStub = sinon.stub(google, 'drive').returns({} as any);
        new GoogleClient(config).getDriveClient();
        expect(driveStub.firstCall.args[0].timeout).to.equal(REQUEST_TIMEOUT_MS);
        expect(authStub.firstCall.args[0]!.clientOptions!.transporterOptions!.timeout).to.equal(REQUEST_TIMEOUT_MS);
    });

    it('creates the client only once', () => {
        sinon.stub(google.auth, 'GoogleAuth').returns({} as any);
        const driveStub = sinon.stub(google, 'drive').returns({} as any);
        const client = new GoogleClient(config);
        client.getDriveClient();
        client.getDriveClient();
        expect(driveStub.calledOnce).to.be.true;
    });

    it('formatPrivateKey returns undefined for an empty key', () => {
        expect(new GoogleClient(config).formatPrivateKey('')).to.be.undefined;
    });
});
