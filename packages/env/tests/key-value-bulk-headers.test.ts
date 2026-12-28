import { describe, expect, it } from 'vitest';

import { linesOfBulk } from '../src/components/key-value/key-value-bulk-rows.js';

/** RFC 9110 §5.5: the space at the edges of a header is no part of it. */
describe('the bulk text of a table of headers', () => {
    const text = 'Accept: application/json\n//X-Trace :  a b ';

    function said(headers: boolean): [string, string, boolean][] {
        const { lines } = linesOfBulk(text, [], undefined, { headers });

        return lines.map(({ name, value, disabled }) => [name, value, disabled]);
    }

    it('takes the space at the edges off each name and value', () => {
        expect(said(true)).toEqual([
            ['Accept', 'application/json', false],
            ['X-Trace', 'a b', true],
        ]);
    });

    it('keeps it in the pairs that are no header, as typed', () => {
        expect(said(false)).toEqual([
            ['Accept', ' application/json', false],
            ['X-Trace ', '  a b', true],
        ]);
    });
});
