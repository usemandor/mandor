import type { RequestExample } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import {
    expectedCookiesOf,
    expectedHeadersOf,
    linesOfRows,
    rowsOfLines,
    sameRows,
    withExpectedCookies,
    withExpectedHeaders,
} from '../../../../../src/renderer/features/requests/lib/expected-lines.js';

const EXAMPLE: RequestExample = {
    body: '',
    contentType: 'text/plain',
    name: 'Creado',
    status: '200',
};

describe('what an example declares, row by row (expected-lines)', () => {
    it('reads no rows from an example that declares nothing', () => {
        expect(expectedHeadersOf(EXAMPLE)).toEqual([]);
        expect(expectedCookiesOf(EXAMPLE)).toEqual([]);
    });

    it('writes headers, and leaves the key out when none is left', () => {
        const written = withExpectedHeaders(EXAMPLE, [{ name: 'x-a', value: '1' }]);

        expect(expectedHeadersOf(written)).toEqual([{ name: 'x-a', value: '1' }]);
        expect(withExpectedHeaders(written, [])).toEqual(EXAMPLE);
    });

    it('writes what a row says of itself, and no empty word of it', () => {
        const rows = [
            { description: 'How many', name: 'X-Total', schema: '{}', value: '3' },
            { description: '', name: 'X-Trace', schema: '', value: 'a' },
        ];

        expect(withExpectedHeaders(EXAMPLE, rows).headers).toEqual([
            rows[0],
            { name: 'X-Trace', value: 'a' },
        ]);
    });

    it('takes a row for itself, whatever the rows of its name say', () => {
        const rows = [
            { description: 'Theme', name: 'Set-Cooki', value: 'a=1' },
            { name: 'Set-Cookie', value: 'b=2' },
        ];

        expect(withExpectedHeaders(EXAMPLE, rows).headers).toEqual(rows);
    });

    it('keeps the attributes of a cookie under its name', () => {
        const example: RequestExample = {
            ...EXAMPLE,
            cookies: [
                { domain: 'a.test', httpOnly: true, name: 'sid', secure: true, value: 'old' },
            ],
        };
        const written = withExpectedCookies(example, [
            { name: 'sid', value: 'new' },
            { name: 'theme', value: 'dark' },
        ]);

        expect(written.cookies).toEqual([
            { domain: 'a.test', httpOnly: true, name: 'sid', secure: true, value: 'new' },
            { httpOnly: false, name: 'theme', secure: false, value: 'dark' },
        ]);
        expect(expectedCookiesOf(written)).toEqual([
            { name: 'sid', value: 'new' },
            { name: 'theme', value: 'dark' },
        ]);
    });

    it('gives each row of a repeated name the attributes of its own cookie', () => {
        const first = { httpOnly: false, name: 'sid', path: '/a', secure: false, value: '1' };
        const second = { httpOnly: true, name: 'sid', path: '/b', secure: true, value: '2' };
        const example: RequestExample = { ...EXAMPLE, cookies: [first, second] };

        expect(
            withExpectedCookies(example, [
                { name: 'sid', value: '1' },
                { name: 'sid', value: '3' },
            ]).cookies,
        ).toEqual([first, { ...second, value: '3' }]);
        expect(withExpectedCookies(example, [{ name: 'sid', value: '2' }]).cookies).toEqual([
            second,
        ]);
    });

    it('leaves the cookies out when none is left', () => {
        const written = withExpectedCookies(EXAMPLE, [{ name: 'sid', value: '1' }]);

        expect(withExpectedCookies(written, [])).toEqual(EXAMPLE);
    });

    it('turns rows into lines and back, each line holding what its row says', () => {
        const rows = [
            { description: 'How many', name: 'x-a', schema: '{}', value: '1' },
            { name: 'x-a', value: '2' },
        ];
        const lines = linesOfRows(rows);

        expect(lines.map((line) => line.id)).toEqual(['0', '1']);
        expect(rowsOfLines(lines)).toEqual(rows);
    });

    it('keeps a line with no name out of the example', () => {
        const lines = [{ disabled: false, id: '0', name: '  ', value: '1' }];

        expect(rowsOfLines(lines)).toEqual([]);
    });

    it('tells two lists of rows apart', () => {
        const row = { name: 'a', value: '1' };

        expect(sameRows([row], [{ ...row, description: '' }])).toBe(true);
        expect(sameRows([row], [{ ...row, value: '2' }])).toBe(false);
        expect(sameRows([row], [{ ...row, name: 'b' }])).toBe(false);
        expect(sameRows([row], [{ ...row, description: 'd' }])).toBe(false);
        expect(sameRows([row], [{ ...row, schema: '{}' }])).toBe(false);
        expect(sameRows([row], [])).toBe(false);
    });
});
