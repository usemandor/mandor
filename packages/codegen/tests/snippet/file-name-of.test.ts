import { describe, expect, it } from 'vitest';

import { fileNameOf, partNameOf } from '../../src/snippet/file-name-of.js';

describe('the name a file goes by in a form', () => {
    it.each([
        ['/home/ana/report.pdf', 'report.pdf'],
        ['C:\\Users\\ana\\report.pdf', 'report.pdf'],
        ['report.pdf', 'report.pdf'],
        ['/home/ana/', ''],
    ])('is the last segment of %s', (path, name) => {
        expect(fileNameOf(path)).toBe(name);
    });
});

describe('a name in the header of a part', () => {
    it('encodes the quote and the line breaks, which would end it', () => {
        expect(partNameOf('a "b"\r\n;c ñ')).toBe('a %22b%22%0D%0A;c ñ');
    });
});
