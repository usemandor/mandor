import { createEnvironment } from '@mandor/schema';
import {
    createCollection,
    createWorkspace,
    writeEnvironment,
    writeRepoTree,
} from '@mandor/store-fs';
import { describe, expect, it } from 'vitest';

import { createStandings } from '../../src/import/standings.js';
import { copiedRepo } from '../support/copied-repo.js';

const repo = copiedRepo(async (root) => {
    await writeRepoTree(root, 'Demo');
    await createWorkspace(root, { id: 'shop', name: 'Shop', kind: 'sync' });
    await createWorkspace(root, { id: 'bank', name: 'Bank', kind: 'sync' });
    await createCollection(root, 'shop', { id: 'orders', name: 'Orders' });
    await writeEnvironment(root, 'shop', createEnvironment({ id: 'prod', name: 'Prod' }));
});

describe('what stands in each workspace', () => {
    it('is what it held when it was first asked of, until it is asked anew', async () => {
        const root = await repo();
        const standings = createStandings();
        const before = await standings(root, 'shop').collections();

        await createCollection(root, 'shop', { id: 'refunds', name: 'Refunds' });

        await expect(standings(root, 'shop').collections()).resolves.toBe(before);
        expect(before.map(({ name }) => name)).toEqual(['Orders']);
        await expect(createStandings()(root, 'shop').collections()).resolves.toHaveLength(2);
    });

    it('is of each workspace apart, its environments too', async () => {
        const root = await repo();
        const standings = createStandings();

        await expect(standings(root, 'bank').collections()).resolves.toEqual([]);
        await expect(standings(root, 'bank').environments()).resolves.toEqual([]);
        await expect(standings(root, 'shop').environments()).resolves.toMatchObject([
            { place: 'environment', name: 'Prod' },
        ]);
    });
});
