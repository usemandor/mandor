import { describe, expect, it } from 'vitest';

import { emptyPlan, plannedPaths } from '../../src/undo/undo-plan.js';

describe('the plan of an undo', () => {
    it('starts with nothing of its own and tells every path it changes', () => {
        const plan = emptyPlan();

        plan.checkout.add('a');
        plan.writes.set('b', 'x');
        plan.deletes.add('c');

        expect(plannedPaths(plan)).toEqual(['a', 'b', 'c']);
        expect(plannedPaths(emptyPlan())).toEqual([]);
    });
});
