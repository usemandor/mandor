import { describe, expect, it } from 'vitest';

import { lossyNumbersOf } from '../../src/format/lossy-numbers.js';

const LONG = '12345678901234567890';

describe('the numbers of a text a parser would change', () => {
    it('are found where a JSON writes them, with all the text says', () => {
        expect(lossyNumbersOf(`{"k":${LONG},"s":"a","n":2}`)).toEqual({
            numbers: [{ at: 5, literal: LONG }],
            said: ['k', String(Number(LONG)), 's', 'a', 'n', '2'],
        });
    });

    it('are found where a YAML writes them, plain', () => {
        const found = lossyNumbersOf(`k: ${LONG}\nq: '${LONG}'\nl: [2, -${LONG}]\n`);

        expect(found.numbers).toEqual([
            { at: 3, literal: LONG },
            { at: expect.any(Number) as number, literal: `-${LONG}` },
        ]);
        expect(found.said).toContain(LONG);
    });

    it.each([
        '{"id":"9f1c2a3b-1234-5678-9012-345678901234"}',
        '{"id":"12345678901234567890"}',
        'id: a12345678901234567890b',
        'version: 1.0.0\ncount: 12',
    ])('are none in %j, which is not parsed for them', (text) => {
        expect(lossyNumbersOf(text)).toEqual({ numbers: [], said: [] });
    });
});
