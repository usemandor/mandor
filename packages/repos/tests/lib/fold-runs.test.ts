import { describe, expect, it } from 'vitest';

import { foldRuns } from '../../src/lib/fold-runs.js';
import { clash, line } from '../support/conflict-fixtures.js';

function lines(count: number) {
    return Array.from({ length: count }, (_, at) => line(String(at)));
}

const PLACE = clash(['b'], ['a'], ['b']);

describe('the stretches of a part worth hiding (fold-runs)', () => {
    it('leaves three lines on each side of a place and hides the rest', () => {
        expect([...foldRuns([...lines(10), PLACE, ...lines(10)])]).toEqual([
            [0, 7],
            [14, 7],
        ]);
    });

    it('does not hide fewer lines than the button would take', () => {
        expect(foldRuns([...lines(6), PLACE]).size).toBe(0);
    });

    it('shows a short part nothing happened in, and hides a long one whole', () => {
        expect(foldRuns(lines(8)).size).toBe(0);
        expect([...foldRuns(lines(9))]).toEqual([[0, 9]]);
    });
});
