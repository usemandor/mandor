import { describe, expect, it } from 'vitest';

import { chosenBlock, openBlock } from '../../src/lib/block-rows.js';
import { clash } from '../support/conflict-fixtures.js';

const PLACE = { key: 'body:0', part: 'body', at: 4 };

describe('the rows of one place of a file (block-rows)', () => {
    it('numbers both sides from the same line and takes the longer of the two', () => {
        const block = openBlock(clash(['b'], ['a'], ['b', 'c']), PLACE);
        const numbers = block.rows.flatMap((row) => (row.kind === 'side' ? [row.at] : []));

        expect(numbers).toEqual([4, 4, 5]);
        expect(block.taken).toBe(2);
    });

    it('keeps ours while nobody picked, and takes as many lines as stay', () => {
        const block = chosenBlock(clash(['b'], ['a'], ['b', 'c'], true), undefined, false, PLACE);

        expect(block.rows.map((row) => row.kind)).toEqual(['chosen', 'kept']);
        expect(block.taken).toBe(1);
    });
});
