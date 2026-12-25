import { collectionResourceOf, type InteropRead } from '@mandor/interop-core';
import { createWorkspace, writeRepoTree } from '@mandor/store-fs';
import { describe, expect, it } from 'vitest';

import { planDocument } from '../../src/import/plan-document.js';
import { copiedRepo } from '../support/copied-repo.js';

const repo = copiedRepo(async (root) => {
    await writeRepoTree(root, 'Demo');
    await createWorkspace(root, { id: 'shop', name: 'Shop', kind: 'sync' });
});

const read: InteropRead = {
    name: 'Orders',
    resources: [
        collectionResourceOf({ name: 'Orders', origin: { kind: 'postman', sourceId: 'orders' } }),
    ],
};

const ask = {
    scope: 'collection',
    workspaceId: 'shop',
    homes: [],
    copyName: (name: string) => `${name} (copy)`,
    stores: ['request'],
    folderSettings: [],
} as const;

describe('the plan of one document', () => {
    it('names a copy and writes over what a person set only when replacing', async () => {
        const root = await repo();
        const copy = await planDocument(root, read, { ...ask, way: 'copy' });
        const replaced = await planDocument(root, read, { ...ask, way: 'replace' });

        expect(copy.plan.entries.map((entry) => entry.name)).toEqual(['Orders (copy)']);
        expect(copy.overEdits).toBe(false);
        expect(replaced.plan.entries.map((entry) => entry.name)).toEqual(['Orders']);
        expect(replaced.overEdits).toBe(true);
    });
});
