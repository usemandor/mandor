import { describe, expect, it } from 'vitest';

import { fontFamilyList, quotedFamily } from '../../src/lib/font-family.js';

describe('a stored font as a font-family list', () => {
    it('leaves a list written by hand, and a name CSS reads, as they are', () => {
        for (const written of [
            'Fira Code, Consolas',
            "'Source Code Pro'",
            'MS Gothic',
            'monospace',
        ]) {
            expect(fontFamilyList(written)).toBe(written);
        }
    });

    it('quotes a name CSS cannot read unquoted, escaping what would close it', () => {
        expect(fontFamilyList('8514oem')).toBe('"8514oem"');
        expect(fontFamilyList('Font (Narrow)')).toBe('"Font (Narrow)"');
        expect(quotedFamily('a"b\\c')).toBe('"a\\"b\\\\c"');
    });

    it('stays empty when nothing was chosen', () => {
        expect(fontFamilyList('  ')).toBe('');
    });
});
