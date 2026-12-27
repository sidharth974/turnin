import { fileExtension, guessMime, isAllowedExt, validatePick } from '@/lib/files';

describe('files helpers', () => {
  it('extension and mime', () => {
    expect(fileExtension('Report.Final.PDF')).toBe('pdf');
    expect(fileExtension('README')).toBe('');
    expect(guessMime('a.png')).toBe('image/png');
    expect(guessMime('a.unknown')).toBe('application/octet-stream');
  });
  it('allowed extensions are case-insensitive and dot-optional', () => {
    expect(isAllowedExt('a.PDF', ['pdf'])).toBe(true);
    expect(isAllowedExt('a.pdf', ['.pdf', '.docx'])).toBe(true);
    expect(isAllowedExt('a.exe', ['pdf'])).toBe(false);
    expect(isAllowedExt('a.exe', [])).toBe(true);
    expect(isAllowedExt('a.exe', undefined)).toBe(true);
  });
});

describe('validatePick', () => {
  const limits = { allowedExt: ['pdf', 'png'], maxFiles: 2, maxBytes: 1024 * 1024 };
  it('accepts a valid file', () => expect(validatePick({ name: 'a.pdf', size: 100 }, 0, limits)).toBeNull());
  it('rejects by count, type and size', () => {
    expect(validatePick({ name: 'a.pdf', size: 100 }, 2, limits)).toMatch(/at most 2/);
    expect(validatePick({ name: 'a.exe', size: 100 }, 0, limits)).toMatch(/not allowed/);
    expect(validatePick({ name: 'a.pdf', size: 5 * 1024 * 1024 }, 0, limits)).toMatch(/larger than 1 MB/);
  });
});
