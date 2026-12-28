import { describe, expect, it } from 'vitest';

import { planContainers } from '../../src/undo/plan-containers.js';
import { emptyPlan } from '../../src/undo/undo-plan.js';
import { blobOf, COL, CREATE, origins, saved, WS } from '../support/origin.js';

const origin = origins();

const WORKSPACE = `${WS}/workspace.yaml`;
const COLLECTION = `${COL}/collection.yaml`;
const DONE = `${COL}/done`;

describe('what held the things that come back', () => {
    it('brings back what left and was there, leaving what stayed or is already planned', async () => {
        const { root } = await origin();
        const back = [{ path: `${DONE}/old.yaml`, blob: 'x' }];
        const taken = await blobOf(root, COLLECTION);
        const id = await saved(root, { [`${WS}/`]: null });
        const plan = emptyPlan();

        plan.writes.set(WORKSPACE, 'name: Otra\n');

        // `done` never had a folder file, so none comes back for it.
        expect(await planContainers(root, plan, `${id}^`, back)).toEqual([
            { path: COLLECTION, blob: taken },
        ]);
        expect(plan.checkout).toEqual(new Set([COLLECTION]));
    });

    it('brings nothing back for what is still held', async () => {
        const { root } = await origin();
        const plan = emptyPlan();

        expect(await planContainers(root, plan, 'HEAD', [{ path: CREATE, blob: 'x' }])).toEqual([]);
        expect(plan.checkout.size).toBe(0);
    });
});
