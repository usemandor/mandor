import { describe, expect, it } from 'vitest';

import { sentLinesOf } from '../../src/socket/sent-lines.js';

describe('the rows that travel', () => {
    it('are the ones on that name something, resolved and in the order written', () => {
        const rows = [
            { name: 'row', key: 'b-{{n}}', value: '{{n}}', enabled: true },
            { name: 'row', key: 'off', value: 'x', enabled: false },
            { name: 'row', key: '', value: 'unnamed', enabled: true },
            { name: 'row', key: 'a', value: '', enabled: true },
        ];

        expect(sentLinesOf(rows, (text) => text.replaceAll('{{n}}', '1'))).toEqual([
            ['b-1', '1'],
            ['a', ''],
        ]);
        expect(sentLinesOf(undefined, (text) => text)).toEqual([]);
    });
});
