import { describe, expect, it } from 'vitest';

import { answerSpellings } from '../../src/redaction/answer-spellings.js';
import { base64SpellingsOf } from '../../src/redaction/base64-spellings.js';
import { REDACTED, redactSpellings } from '../../src/redaction/redact.js';

const SECRET = 's3cr3t/Ñ+valor';

function echoed(before: string, after: string, encoding: 'base64' | 'base64url'): string {
    const bytes = Buffer.from(`${before}${SECRET}${after}`).toString(encoding);

    return redactSpellings(bytes, answerSpellings([SECRET]));
}

describe('the spellings base64 gives a value', () => {
    it.each(['base64', 'base64url'] as const)('finds it between other bytes, in %s', (encoding) => {
        const around = ['', 'a', 'ab', 'abc', 'user:'];
        const texts = around.flatMap((before) =>
            around.map((after) => echoed(before, after, encoding)),
        );
        // What is left spells no more than the bits it shares with its neighbours.
        const left = texts.flatMap((text) =>
            text.split(REDACTED).map((piece) => Buffer.from(piece, encoding).toString()),
        );

        expect(texts.filter((text) => !text.includes(REDACTED))).toEqual([]);
        expect(left.filter((piece) => /3cr|alo/u.test(piece))).toEqual([]);
    });

    it('hides the credentials of a Basic header that comes back', () => {
        const header = `Basic ${Buffer.from('ana:clave-larga').toString('base64')}`;

        expect(redactSpellings(header, answerSpellings(['clave-larga']))).toContain(REDACTED);
        expect(redactSpellings(header, answerSpellings(['clave-larga']))).not.toContain(
            Buffer.from('ana:clave-larga').toString('base64').slice(8, 16),
        );
    });

    it('looks for a short value only when it stands alone', () => {
        expect(new Set(base64SpellingsOf('123'))).toEqual(new Set(['MTIz']));
        expect(base64SpellingsOf('12345678').every(({ length }) => length >= 9)).toBe(true);
    });

    it('leaves other base64 as it is', () => {
        const other = Buffer.from('nada que esconder por aquí').toString('base64');

        expect(redactSpellings(other, answerSpellings([SECRET]))).toBe(other);
    });
});
