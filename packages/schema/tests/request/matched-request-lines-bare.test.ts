import { describe, expect, it } from 'vitest';

import { matchedRequestLines } from '../../src/request/matched-request-lines.js';

describe('a pair written with no equals sign', () => {
    const bare = { bare: true, enabled: true, key: 'wsdl', value: '' };

    it('makes a bare row, and the sign written after its name takes the mark away', () => {
        const [made] = matchedRequestLines([{ bare: true, key: 'wsdl', value: '' }], []).lines;

        expect(made).toEqual(bare);
        expect(
            matchedRequestLines([{ bare: false, key: 'wsdl', value: '' }], [bare]).lines,
        ).toEqual([{ enabled: true, key: 'wsdl', value: '' }]);
    });

    it('keeps the mark of the row when the text does not speak of it', () => {
        const { lines } = matchedRequestLines([{ key: 'wsdl', value: '' }], [bare]);

        expect(lines[0]).toBe(bare);
    });

    it('loses the mark with a value, and a row that keeps its sign stays itself', () => {
        const signed = { enabled: true, key: 'a', value: '' };

        expect(matchedRequestLines([{ key: 'wsdl', value: '1' }], [bare]).lines).toEqual([
            { enabled: true, key: 'wsdl', value: '1' },
        ]);
        expect(matchedRequestLines([{ bare: false, key: 'a', value: '' }], [signed]).lines[0]).toBe(
            signed,
        );
        expect(matchedRequestLines([{ bare: true, key: 'b', value: '2' }], []).lines).toEqual([
            { enabled: true, key: 'b', value: '2' },
        ]);
    });
});
