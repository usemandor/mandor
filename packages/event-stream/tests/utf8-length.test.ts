import { describe, expect, it } from 'vitest';

import { utf8Length } from '../src/utf8-length.js';

describe('counting the bytes of a text', () => {
    it.each(['', 'plain', 'ñandú', '日本', '😀 a', '\u007f\u0080\u07ff\u0800\uffff'])(
        'counts %j as an encoder writes it',
        (text) => {
            expect(utf8Length(text)).toBe(Buffer.byteLength(text));
        },
    );

    /** It is weighed 64 KiB at a time: a character may fall on the edge of two stretches. */
    it.each(['a', 'ñ', '日', '😀'])('counts a long text of %j wherever it is cut', (character) => {
        for (const lead of ['', 'a', 'aa', 'aaa']) {
            const text = lead + character.repeat(70_000);

            expect(utf8Length(text)).toBe(Buffer.byteLength(text));
        }
    });
});
