import { describe, expect, it } from 'vitest';

import { actedPaths } from '../../src/tree/acted-paths.js';

const TAKEN = ['guides/a.md', 'api/c.md'];

describe('what a gesture on one row acts on (actedPaths)', () => {
    it('acts on everything taken when the row is one of them', () => {
        expect(actedPaths(TAKEN, 'api/c.md')).toEqual(TAKEN);
    });

    /** Taking some rows and then pointing at another is not asking about the ones taken. */
    it('acts on the row alone when it is not among the ones taken', () => {
        expect(actedPaths(TAKEN, 'guides')).toEqual(['guides']);
    });

    it('acts on the row alone when nothing is taken', () => {
        expect(actedPaths([], 'guides')).toEqual(['guides']);
    });
});
