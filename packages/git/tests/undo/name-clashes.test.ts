import { describe, expect, it } from 'vitest';

import { nameClashes, type Returning } from '../../src/undo/name-clashes.js';
import { emptyPlan, type UndoPlan } from '../../src/undo/undo-plan.js';
import { blobOf, COL, CREATE, origins, saved, SHOW } from '../support/origin.js';

const origin = origins();

const OTHER = `${COL}/other.yaml`;

type Planned = { plan: UndoPlan; returning: Returning[] };

/** Deletes `paths` and plans to check them out again, as undoing that change would. */
async function bringingBack(root: string, paths: string[]): Promise<Planned> {
    const returning = await Promise.all(
        paths.map(async (path) => ({ path, blob: await blobOf(root, path) })),
    );
    const plan = emptyPlan();

    await saved(root, Object.fromEntries(paths.map((path) => [path, null])));
    paths.forEach((path) => plan.checkout.add(path));

    return { plan, returning };
}

describe('a name what comes back would share with something of today', () => {
    it('is told and leaves the plan as it was', async () => {
        const { root } = await origin();
        const { plan, returning } = await bringingBack(root, [SHOW]);

        await saved(root, { [OTHER]: 'name: VER PEDIDO\n' });

        expect(await nameClashes(root, plan, returning, false)).toEqual([
            { reason: 'name-taken', name: 'Ver pedido' },
        ]);
        expect(plan.checkout).toEqual(new Set([SHOW]));
        expect(plan.writes.size).toBe(0);
    });

    it('is no clash with what the same plan takes away', async () => {
        const { root } = await origin();
        const { plan, returning } = await bringingBack(root, [SHOW]);

        await saved(root, { [OTHER]: 'name: Ver pedido\n' });
        plan.deletes.add(OTHER);

        expect(await nameClashes(root, plan, returning, false)).toEqual([]);
    });

    it('is no new name for a file that already has it today', async () => {
        const { root } = await origin();
        const plan = emptyPlan();
        const returning = [{ path: CREATE, blob: await blobOf(root, CREATE) }];

        await saved(root, { [OTHER]: 'name: Crear pedido\n' });
        plan.checkout.add(CREATE);

        expect(await nameClashes(root, plan, returning, false)).toEqual([]);
    });

    it('gives a free name that nothing else coming back has', async () => {
        const { root } = await origin();
        const second = `${COL}/show-2.yaml`;

        await saved(root, { [second]: 'name: Ver pedido 2\n' });

        const { plan, returning } = await bringingBack(root, [second, SHOW]);

        await saved(root, { [OTHER]: 'name: Ver pedido\n' });

        expect(await nameClashes(root, plan, returning, true)).toEqual([]);
        expect(plan.checkout).toEqual(new Set([second]));
        expect(plan.writes.get(SHOW)).toContain('name: Ver pedido 3\n');
    });

    it('is told even when renaming for a file too broken to write another name in', async () => {
        const { root } = await origin();

        await saved(root, { [SHOW]: 'name: Ver pedido\nurl: [\n' });

        const { plan, returning } = await bringingBack(root, [SHOW]);

        await saved(root, { [OTHER]: 'name: Ver pedido\n' });

        expect(await nameClashes(root, plan, returning, true)).toEqual([
            { reason: 'name-taken', name: 'Ver pedido' },
        ]);
        expect(plan.checkout).toEqual(new Set([SHOW]));
    });
});
