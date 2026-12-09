import { expect } from 'chai';
import { escapeQueryValue, optionalPositiveInt, parseDriveId, sanitizeFileName } from '../../src/lib/validation';

describe('validation', () => {
    it('parseDriveId keeps a plain ID', () => {
        expect(parseDriveId(' 1AbC-d_9 ')).to.equal('1AbC-d_9');
    });

    it('parseDriveId reads folder, file and open URLs', () => {
        expect(parseDriveId('https://drive.google.com/drive/folders/1Folder_Id?usp=sharing')).to.equal('1Folder_Id');
        expect(parseDriveId('https://docs.google.com/document/d/1Doc-Id/edit')).to.equal('1Doc-Id');
        expect(parseDriveId('https://drive.google.com/open?id=1Open')).to.equal('1Open');
    });

    it('escapeQueryValue escapes quotes and backslashes', () => {
        expect(escapeQueryValue("Tom's \\ file")).to.equal("Tom\\'s \\\\ file");
    });

    it('sanitizeFileName replaces forbidden characters', () => {
        expect(sanitizeFileName('a/b:c*?.pdf')).to.equal('a_b_c__.pdf');
        expect(sanitizeFileName('  ')).to.equal('unnamed');
    });

    it('optionalPositiveInt accepts empty values and valid numbers', () => {
        expect(optionalPositiveInt(undefined, 'pageSize', 10)).to.be.undefined;
        expect(optionalPositiveInt('5', 'pageSize', 10)).to.equal(5);
    });

    it('optionalPositiveInt rejects invalid numbers', () => {
        expect(() => optionalPositiveInt(0, 'pageSize', 10)).to.throw('Invalid parameter pageSize');
        expect(() => optionalPositiveInt(11, 'pageSize', 10)).to.throw('Invalid parameter pageSize');
        expect(() => optionalPositiveInt(1.5, 'pageSize', 10)).to.throw('Invalid parameter pageSize');
    });
});
