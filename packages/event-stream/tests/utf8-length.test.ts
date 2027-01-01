import { describe, expect, it } from 'vitest';

import { utf8Length } from '../src/utf8-length.js';

describe('counting the bytes of a text', () => {
    it.each(['', 'plain', 'ñandú', '日本', '😀 a', '\u007f\u0080\u07ff\u0800\uffff'])(
        'counts %j as an encoder writes it',
        (text) => {
            expect(utf8Length(text)).toBe(Buffer.byteLength(text));
        },
    );
});
