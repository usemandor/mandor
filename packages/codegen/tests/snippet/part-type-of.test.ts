import { describe, expect, it } from 'vitest';

import { partTypeOf } from '../../src/snippet/part-type-of.js';

function typeOf(contentType: string | undefined): string | undefined {
    return partTypeOf({ name: 'a', value: '1', kind: 'text', contentType });
}

describe('the type a snippet says of a part', () => {
    it('is none when the field names nothing', () => {
        expect([typeOf(undefined), typeOf(''), typeOf('  ')]).toEqual([
            undefined,
            undefined,
            undefined,
        ]);
    });

    it('is trimmed and held on one line, so it opens no other header', () => {
        expect(typeOf(' a/b ')).toBe('a/b');
        expect(typeOf('a/b\r\nX: 1')).toBe('a/b%0D%0AX: 1');
    });
});
