import { describe, expect, it } from 'vitest';

import { nextPending } from '../../src/lib/next-pending.js';

const [a, b, c] = [{ id: 'a' }, { id: 'b' }, { id: 'c' }] as const;

describe('the file to go to after answering one (next-pending)', () => {
    it('takes the next that waits, going around', () => {
        expect(nextPending([a, b, c], [a, b, c], 'b')).toBe('c');
        expect(nextPending([a, b, c], [a, c], 'c')).toBe('a');
    });

    it('is none when nothing else waits', () => {
        expect(nextPending([a, b], [b], 'b')).toBeUndefined();
    });
});
