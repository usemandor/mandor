import { describe, expect, it } from 'vitest';

import { bodyDiff, bodyNoteOf } from '../../../../src/renderer/features/history/lib/body-diff.js';
import { httpResponseWith, textBody } from '../../support/http-response.js';

const JSON_TYPE: [string, string][] = [['content-type', 'application/json']];
const SHA_A = 'a'.repeat(64);
const SHA_B = 'b'.repeat(64);

function textual(text: string, headers: [string, string][] = []) {
    return httpResponseWith({ body: textBody(text), headers });
}

/** The size the settings start at. */
const LIMIT = 5 * 1_048_576;

describe('comparing the bodies of two responses', () => {
    it('says nothing is there to compare when neither has a body', () => {
        expect(bodyDiff(httpResponseWith(), httpResponseWith(), LIMIT)).toEqual({ kind: 'empty' });
    });

    it('hands the text of both over whole, for the editor to find the lines', () => {
        const diff = bodyDiff(textual('one\ntwo\nthree'), textual('one\n2\nthree'), LIMIT);

        expect(diff).toEqual({
            after: 'one\n2\nthree',
            before: 'one\ntwo\nthree',
            kind: 'text',
            language: 'plaintext',
        });
    });

    it('lays out JSON that starts with a byte order mark too', () => {
        const diff = bodyDiff(textual('\uFEFF{"a":1}'), textual('{"a":2}'), LIMIT);

        expect(diff).toEqual({
            after: '{\n    "a": 2\n}',
            before: '{\n    "a": 1\n}',
            kind: 'text',
            language: 'jsonc',
        });
    });

    it('lays JSON out before comparing, so only what moved shows', () => {
        const diff = bodyDiff(
            textual('{"a":1,"b":2}', JSON_TYPE),
            textual('{ "a": 1,   "b": 3 }', JSON_TYPE),
            LIMIT,
        );

        expect(diff).toEqual({
            after: '{\n    "a": 1,\n    "b": 3\n}',
            before: '{\n    "a": 1,\n    "b": 2\n}',
            kind: 'text',
            language: 'jsonc',
        });
    });

    it('compares JSON that does not parse as the text it came as', () => {
        const diff = bodyDiff(textual('{"a":', JSON_TYPE), textual('{"a":1', JSON_TYPE), LIMIT);

        expect(diff).toMatchObject({ after: '{"a":1', before: '{"a":', kind: 'text' });
    });

    it('sets a body against no body as all added or all removed', () => {
        const added = bodyDiff(httpResponseWith(), textual('x'), LIMIT);
        const removed = bodyDiff(textual('x'), httpResponseWith(), LIMIT);

        expect(added).toMatchObject({ after: 'x', before: '', kind: 'text' });
        expect(removed).toMatchObject({ after: '', before: 'x', kind: 'text' });
    });

    it('compares a stored body by its reference and says only equal or different', () => {
        const stored = (ref: string) =>
            httpResponseWith({
                body: { bytes: 70000, contentType: 'text/plain', kind: 'stored', ref },
            });

        expect(bodyDiff(stored(SHA_A), stored(SHA_A), LIMIT)).toEqual({
            kind: 'opaque',
            same: true,
        });
        expect(bodyDiff(stored(SHA_A), stored(SHA_B), LIMIT)).toEqual({
            kind: 'opaque',
            same: false,
        });
    });

    it('compares a binary body by its bytes and says only equal or different', () => {
        const binary = (data: string) =>
            httpResponseWith({ body: { data, encoding: 'base64', kind: 'inline' } });

        expect(bodyDiff(binary('AAEC'), binary('AAEC'), LIMIT)).toEqual({
            kind: 'opaque',
            same: true,
        });
        expect(bodyDiff(binary('AAEC'), binary('AAED'), LIMIT)).toEqual({
            kind: 'opaque',
            same: false,
        });
    });

    it('never calls a stored body equal to one that stayed in memory', () => {
        const stored = httpResponseWith({
            body: { bytes: 3, contentType: 'text/plain', kind: 'stored', ref: SHA_A },
        });

        expect(bodyDiff(stored, textual('abc'), LIMIT)).toEqual({ kind: 'opaque', same: false });
    });

    it('does not lay out a text too large to read line by line', () => {
        const huge = 'x'.repeat(LIMIT + 1);

        expect(bodyDiff(textual(huge), textual(huge), LIMIT)).toEqual({
            kind: 'opaque',
            same: true,
        });
        expect(bodyDiff(textual(huge), textual('small'), LIMIT)).toEqual({
            kind: 'opaque',
            same: false,
        });
    });

    it('lays out a text past the shipped size once the limit is raised', () => {
        const huge = 'x'.repeat(LIMIT + 1);

        expect(bodyDiff(textual(huge), textual('small'), 2 * LIMIT).kind).toBe('text');
    });

    it('says of a body it does not show that there is none, or whether the two match', () => {
        expect(bodyNoteOf({ kind: 'empty' })).toBe('bodyEmpty');
        expect(bodyNoteOf({ kind: 'opaque', same: true })).toBe('bodySame');
        expect(bodyNoteOf({ kind: 'opaque', same: false })).toBe('bodyDifferent');
    });
});

describe('comparing bodies in another charset than utf-8', () => {
    it('lays out the text each one reads as in the charset it declares', () => {
        const latin = (value: string) =>
            httpResponseWith({
                body: { kind: 'inline', encoding: 'base64', data: btoa(value) },
                headers: [['content-type', 'text/plain; charset=iso-8859-1']],
            });

        expect(bodyDiff(latin('año'), latin('años'), LIMIT)).toMatchObject({
            after: 'años',
            before: 'año',
            kind: 'text',
        });
    });
});
