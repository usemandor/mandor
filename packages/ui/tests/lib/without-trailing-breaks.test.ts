import { describe, expect, it } from 'vitest';

import { withoutTrailingBreaks } from '../../src/lib/without-trailing-breaks.js';

describe('a text without the line breaks it ends with', () => {
    it('drops every break at the end, of either system', () => {
        expect(withoutTrailingBreaks('token\r\n\n')).toBe('token');
    });

    it('keeps the breaks inside and the spaces at the end', () => {
        expect(withoutTrailingBreaks('a\nb ')).toBe('a\nb ');
    });

    it('leaves nothing of a text that is only breaks', () => {
        expect(withoutTrailingBreaks('\n\n')).toBe('');
        expect(withoutTrailingBreaks('')).toBe('');
    });
});
