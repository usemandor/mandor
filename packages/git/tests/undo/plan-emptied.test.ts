import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import type { ChangedFile } from '../../src/history/history-entry.js';
import { planEmptied } from '../../src/undo/plan-emptied.js';
import { emptyPlan, type UndoPlan } from '../../src/undo/undo-plan.js';
import { COL, CREATE, origins, saved, SHOW, WS } from '../support/origin.js';

const origin = origins();

const COLLECTION = `${COL}/collection.yaml`;
const INNER = `${COL}/done/folder.yaml`;
const ORDER = `${WS}/docs/docs.yaml`;

function leaving(...paths: string[]): { plan: UndoPlan; files: ChangedFile[] } {
    const plan = emptyPlan();
    const files = paths.map((path) => ({
        path,
        status: 'added' as const,
        before: null,
        after: 'a',
    }));

    paths.forEach((path) => plan.deletes.add(path));

    return { plan, files };
}

describe('a thing that leaves with things still inside', () => {
    it('takes its list of order with it when that is all that stays', async () => {
        const { root } = await origin();
        const { plan, files } = leaving(`${WS}/workspace.yaml`, COLLECTION, CREATE, SHOW);
        const collections = `${WS}/collections/collections.yaml`;
        const rest = [`${WS}/environments/qa.yaml`, `${WS}/docs/guide.md`];

        [...rest, `${WS}/connections/live.yaml`].forEach((path) => plan.deletes.add(path));
        plan.writes.set(ORDER, 'order: []\n');
        plan.checkout.add(collections);

        expect(await planEmptied(root, plan, files)).toEqual([]);
        expect(plan.deletes).toContain(ORDER);
        expect(plan.deletes).toContain(collections);
        expect(plan.writes.size).toBe(0);
        expect(plan.checkout.size).toBe(0);
    });

    it('answers every thing that holds something, saved or not, however deep', async () => {
        const { root } = await origin();

        await saved(root, { [INNER]: 'name: Hechas\n' });
        await writeFile(join(root, `${COL}/done/draft.yaml`), 'name: Borrador\n');

        const { plan, files } = leaving(COLLECTION, INNER, CREATE, SHOW);

        expect(await planEmptied(root, plan, files)).toEqual(files.slice(0, 2));
    });

    it('asks nothing of a thing that holds none', async () => {
        const { root } = await origin();
        const { plan, files } = leaving(SHOW);

        expect(await planEmptied(root, plan, files)).toEqual([]);
        expect(plan.deletes).toEqual(new Set([SHOW]));
    });
});
