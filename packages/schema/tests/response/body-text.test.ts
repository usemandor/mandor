import { describe, expect, it } from 'vitest';

import { bodyTextOf } from '../../src/response/body-text.js';
import { declaredAsUtf8 } from '../../src/response/declared-charset.js';
import type { ResponseBody } from '../../src/response/response-body.js';

function answer(body: ResponseBody | null, type = 'application/json') {
    return { body, headers: [['Content-Type', type]] as [string, string][] };
}

function bytes(data: string): ResponseBody {
    return { kind: 'inline', encoding: 'base64', data };
}

function text(value: string): ResponseBody {
    return { kind: 'inline', encoding: 'utf8', text: value };
}

describe('the text of a body, read in the charset its type declares (bodyTextOf)', () => {
    it('reads utf-8 when the type declares none, without the byte order mark', () => {
        expect(bodyTextOf(answer(text('\uFEFF{"n":"año"}')))).toBe('{"n":"año"}');
    });

    it('reads bytes that are not utf-8 by the charset declared', () => {
        const latin = btoa('año');

        expect(bodyTextOf(answer(bytes(latin), 'text/plain; charset=ISO-8859-1'))).toBe('año');
    });

    /** UTF-16 and JIS of plain letters are valid UTF-8, so they cross as text. */
    it('reads again what crossed as text and declares another charset', () => {
        const wide = text('{\0}\0');
        const jis = text('\u001B$BF|\u001B(B');

        expect(bodyTextOf(answer(wide, 'application/json; charset=utf-16le'))).toBe('{}');
        expect(bodyTextOf(answer(jis, 'text/plain; charset=iso-2022-jp'))).toBe('日');
    });

    it('has no text for bytes that are not valid in the charset, nor for none in memory', () => {
        const stored = { kind: 'stored' as const, ref: 'a', bytes: 1, contentType: 'text/csv' };

        expect(bodyTextOf(answer(bytes(btoa('año'))))).toBeUndefined();
        expect(bodyTextOf(answer(bytes(btoa('abc')), 'text/plain; charset=utf-16le'))).toBe(
            undefined,
        );
        expect(bodyTextOf(answer(stored))).toBeUndefined();
        expect(bodyTextOf(answer(null))).toBeUndefined();
    });
});

describe('the headers of a body kept as text (declaredAsUtf8)', () => {
    it('declares utf-8 where the type named another charset, and touches nothing else', () => {
        expect(
            declaredAsUtf8([
                ['content-type', 'text/plain; charset="latin1"; x=1'],
                ['x-note', '; charset=latin1'],
            ]),
        ).toEqual([
            ['content-type', 'text/plain; charset=utf-8; x=1'],
            ['x-note', '; charset=latin1'],
        ]);
    });
});
