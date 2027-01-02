import { describe, expect, it } from 'vitest';

import { joinSmall } from '../../src/mqtt/join-small.js';

const LARGE = Buffer.alloc(100_000, 7);

describe('joining the pieces of a packet', () => {
    it('puts the small ones together, in order', () => {
        expect(joinSmall([Buffer.from('a'), Buffer.from('b'), Buffer.from('c')])).toEqual([
            Buffer.from('abc'),
        ]);
    });

    it('hands a large one over as it is, with no copy', () => {
        const parts = joinSmall([Buffer.from('head'), LARGE, Buffer.from('tail')]);

        expect(parts.map(({ length }) => length)).toEqual([4, LARGE.length, 4]);
        expect(parts[1]).toBe(LARGE);
    });

    it('never ends with a piece of no bytes after one that has some', () => {
        expect(joinSmall([LARGE, Buffer.alloc(0)])).toEqual([LARGE]);
        expect(joinSmall([Buffer.alloc(0)])).toEqual([Buffer.alloc(0)]);
    });
});
