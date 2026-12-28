import { describe, expect, it } from 'vitest';

import { writtenAddressOf } from '../../src/export/written-address.js';

describe('writtenAddressOf', () => {
    it('keeps the pairs of the query as written, apart from the path and the hash', () => {
        expect(writtenAddressOf('{{base}}/a?x=1&wsdl&y=a=b#top')).toEqual({
            base: '{{base}}/a',
            pairs: [
                { text: 'x=1', key: 'x', value: '1' },
                { text: 'wsdl', key: 'wsdl', value: '', bare: true },
                { text: 'y=a=b', key: 'y', value: 'a=b' },
            ],
            hash: '#top',
        });
    });

    it('has neither pairs nor hash for a plain path', () => {
        expect(writtenAddressOf('/a')).toEqual({ base: '/a', pairs: [], hash: '' });
    });
});
