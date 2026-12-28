import type { RequestExample } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import {
    expectedCookiesOf,
    expectedHeadersOf,
    linesOfPairs,
    pairsOfLines,
    samePairs,
    withExpectedCookies,
    withExpectedHeaders,
} from '../../../../../src/renderer/features/requests/lib/expected-lines.js';

const EXAMPLE: RequestExample = {
    body: '',
    contentType: 'text/plain',
    name: 'Creado',
    status: '200',
};

describe('what an example declares, as pairs (expected-lines)', () => {
    it('reads no pairs from an example that declares nothing', () => {
        expect(expectedHeadersOf(EXAMPLE)).toEqual([]);
        expect(expectedCookiesOf(EXAMPLE)).toEqual([]);
    });

    it('writes headers, and leaves the key out when none is left', () => {
        const written = withExpectedHeaders(EXAMPLE, [['x-a', '1']]);

        expect(expectedHeadersOf(written)).toEqual([['x-a', '1']]);
        expect(withExpectedHeaders(written, [])).toEqual(EXAMPLE);
    });

    it('keeps what a header says of itself while its line is edited', () => {
        const total = { name: 'X-Total', value: '3', description: 'How many', schema: '{}' };
        const written = withExpectedHeaders({ ...EXAMPLE, headers: [total] }, [
            ['X-New', 'a'],
            ['X-Total', '4'],
        ]);

        expect(written.headers).toEqual([
            { name: 'X-New', value: 'a' },
            { ...total, value: '4' },
        ]);
    });

    it('keeps what a header says of itself while its name is typed over', () => {
        const total = { name: 'X-Total', value: '3', description: 'How many', schema: '{}' };
        const trace = { name: 'X-Trace', value: 'a', description: 'Who asked' };
        const example = { ...EXAMPLE, headers: [total, trace] };

        expect(
            withExpectedHeaders(example, [
                ['X-Tota', '3'],
                ['X-Trace', 'a'],
            ]).headers,
        ).toEqual([{ ...total, name: 'X-Tota' }, trace]);
    });

    it('keeps each header its own when the one between is removed', () => {
        const rows = ['a', 'b', 'c'].map((name) => ({ name, value: '1', description: name }));
        const written = withExpectedHeaders({ ...EXAMPLE, headers: rows }, [
            ['a', '1'],
            ['c', '1'],
        ]);

        expect(written.headers).toEqual([rows[0], rows[2]]);
    });

    it('tells two headers of one name apart', () => {
        const first = { name: 'Set-Cookie', value: 'a=1', description: 'Session' };
        const second = { name: 'Set-Cookie', value: 'b=2', description: 'Theme' };
        const example = { ...EXAMPLE, headers: [first, second] };

        expect(withExpectedHeaders(example, [['Set-Cookie', 'b=2']]).headers).toEqual([second]);
        expect(
            withExpectedHeaders(example, [
                ['Set-Cooki', 'a=1'],
                ['Set-Cookie', 'b=2'],
            ]).headers,
        ).toEqual([{ ...first, name: 'Set-Cooki' }, second]);
    });

    it('keeps the attributes of a cookie under its name', () => {
        const example: RequestExample = {
            ...EXAMPLE,
            cookies: [
                { domain: 'a.test', httpOnly: true, name: 'sid', secure: true, value: 'old' },
            ],
        };
        const written = withExpectedCookies(example, [
            ['sid', 'new'],
            ['theme', 'dark'],
        ]);

        expect(written.cookies).toEqual([
            { domain: 'a.test', httpOnly: true, name: 'sid', secure: true, value: 'new' },
            { httpOnly: false, name: 'theme', secure: false, value: 'dark' },
        ]);
        expect(expectedCookiesOf(written)).toEqual([
            ['sid', 'new'],
            ['theme', 'dark'],
        ]);
    });

    it('gives each row of a repeated name the attributes of its own cookie', () => {
        const first = { httpOnly: false, name: 'sid', path: '/a', secure: false, value: '1' };
        const second = { httpOnly: true, name: 'sid', path: '/b', secure: true, value: '2' };
        const example: RequestExample = { ...EXAMPLE, cookies: [first, second] };

        expect(
            withExpectedCookies(example, [
                ['sid', '1'],
                ['sid', '3'],
            ]).cookies,
        ).toEqual([first, { ...second, value: '3' }]);
        expect(withExpectedCookies(example, [['sid', '2']]).cookies).toEqual([second]);
    });

    it('leaves the cookies out when none is left', () => {
        const written = withExpectedCookies(EXAMPLE, [['sid', '1']]);

        expect(withExpectedCookies(written, [])).toEqual(EXAMPLE);
    });

    it('turns pairs into lines and back', () => {
        const lines = linesOfPairs([
            ['x-a', '1'],
            ['x-a', '2'],
        ]);

        expect(lines.map((line) => line.id)).toEqual(['0', '1']);
        expect(pairsOfLines(lines)).toEqual([
            ['x-a', '1'],
            ['x-a', '2'],
        ]);
    });

    it('keeps a line with no name out of the example', () => {
        const lines = [{ disabled: false, id: '0', name: '  ', value: '1' }];

        expect(pairsOfLines(lines)).toEqual([]);
    });

    it('tells two lists of pairs apart', () => {
        expect(samePairs([['a', '1']], [['a', '1']])).toBe(true);
        expect(samePairs([['a', '1']], [['a', '2']])).toBe(false);
        expect(samePairs([['a', '1']], [['b', '1']])).toBe(false);
        expect(samePairs([['a', '1']], [])).toBe(false);
    });
});
