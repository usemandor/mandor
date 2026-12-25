import { collectionResourceOf, type ImportResource, type InteropRead } from '@mandor/interop-core';
import { applyImportPlan, createWorkspace, writeRepoTree } from '@mandor/store-fs';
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

function environment(base: string): ImportResource {
    const variables = [{ name: 'base', value: base, enabled: true, secret: false }];

    return {
        place: 'environment',
        itemKind: null,
        route: 'prod',
        name: 'Prod',
        fields: { name: 'Prod', variables },
        origin: { kind: 'postman', sourceId: 'orders' },
        degradations: [],
    };
}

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

    it('copies a collection and not the environment that already says the same', async () => {
        const root = await repo();
        const whole = { ...read, resources: [...read.resources, environment('https://a.test')] };
        const changed = { ...read, resources: [environment('https://b.test')] };
        const { plan } = await planDocument(root, whole, { ...ask, way: 'update' });

        await applyImportPlan(root, 'shop', plan);

        const copy = await planDocument(root, whole, { ...ask, way: 'copy' });
        const other = await planDocument(root, changed, { ...ask, way: 'copy' });

        expect(copy.plan.entries.map((entry) => entry.name)).toEqual(['Orders (copy)']);
        expect(other.plan.entries.map((entry) => entry.name)).toEqual(['Prod (Orders)']);
    });
});
