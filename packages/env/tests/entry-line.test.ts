import { describe, expect, it } from 'vitest';

import { nextLineId } from '../src/lib/entry-line.js';

describe('nextLineId', () => {
    it('counts one past the highest numeric id, skipping the ones that are not numbers', () => {
        expect(nextLineId([{ id: '0' }, { id: '2' }, { id: 'x' }])).toBe('3');
        expect(nextLineId([])).toBe('0');
    });
});
