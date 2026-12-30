import { describe, expect, it } from 'vitest';

import { queryParamsOf } from '../../../../src/renderer/features/history/lib/query-params.js';

describe('the params of a sent address', () => {
    it('are read in the order they went, decoded, with repeats', () => {
        expect(queryParamsOf('http://localhost/a?b=2&a=x%20y&b=3#frag')).toEqual([
            ['b', '2'],
            ['a', 'x y'],
            ['b', '3'],
        ]);
    });

    it('keep a plus as it went', () => {
        expect(queryParamsOf('http://localhost/a?q=1+2')).toEqual([['q', '1+2']]);
    });

    it('are none without a query', () => {
        expect(queryParamsOf('http://localhost/a#x?y=1')).toEqual([]);
    });
});
