import { describe, expect, it } from 'vitest';

import { isCopy } from '../../src/filed-tree/is-copy.js';

describe('a file that repeats the name of another (is-copy)', () => {
    it('is told by its mark alone', () => {
        expect(isCopy({ duplicate: true })).toBe(true);
        expect(isCopy({ path: 'guide.md' })).toBe(false);
    });
});
