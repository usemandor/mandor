import { collectionResourceOf, type ImportResource, type InteropRead } from '@mandor/interop-core';
import { createEnvironment } from '@mandor/schema';
import {
    applyImportPlan,
    buildImportPlan,
    createWorkspace,
    writeEnvironment,
    writeRepoTree,
} from '@mandor/store-fs';
import { describe, expect, it } from 'vitest';

import { arrivalsOf, holdsOf, isHere, notesOf } from '../../src/import/read-facts.js';
import { fixtureFormat } from '../interop/fixture-format.js';
import { copiedRepo } from '../support/copied-repo.js';

const repo = copiedRepo(async (root) => {
    await writeRepoTree(root, 'Demo');
    await createWorkspace(root, { id: 'shop', name: 'Shop', kind: 'sync' });
});

const KEEPS = { stores: ['request'] as const, folderSettings: ['variables'] as const };

const collection = collectionResourceOf({
    name: 'Orders',
    description: 'all of them',
    origin: { kind: 'postman', sourceId: 'orders' },
});

function readOf(...resources: ImportResource[]): InteropRead {
    return { name: 'Orders', resources };
}

function placed(place: ImportResource['place'], route: string): ImportResource {
    return { ...collection, place, route, name: route, fields: {} };
}

const door = { scope: 'collection', workspaceId: 'shop' } as const;

describe('what a read says of its document', () => {
    it('says what it holds, a whole workspace before anything', () => {
        const environment = placed('environment', 'prod');
        const globals = placed('globals', 'globals');

        expect(holdsOf({ ...fixtureFormat, ownWorkspace: true }, readOf(collection))).toBe(
            'workspace',
        );
        expect(holdsOf(fixtureFormat, readOf(environment, collection))).toBe('collection');
        expect(holdsOf(fixtureFormat, readOf(globals, environment))).toBe('environment');
        expect(holdsOf(fixtureFormat, readOf(globals))).toBe('globals');
        expect(holdsOf(fixtureFormat, readOf())).toBeNull();
    });

    it('says once each thing the app will not keep as it came', () => {
        const noted: ImportResource = {
            ...collection,
            degradations: [{ code: 'circularSchema', values: {} }],
        };
        const notes = notesOf(readOf(noted, noted), 'collection', KEEPS);

        expect(notes.map((note) => note.code)).toEqual([
            'circularSchema',
            'collectionKeepsNoDescription',
        ]);
    });

    it('says a workspace holds nothing of a document it never took', async () => {
        const root = await repo();

        await expect(isHere(root, door, arrivalsOf(readOf(collection)))).resolves.toBe(false);
        await expect(
            isHere(root, { scope: 'workspace' }, arrivalsOf(readOf(collection))),
        ).resolves.toBe(false);
        await expect(
            isHere(
                root,
                { scope: 'collection', workspaceId: 'gone' },
                arrivalsOf(readOf(collection)),
            ),
        ).resolves.toBe(false);
    });

    it('finds the collection an earlier import of the document wrote', async () => {
        const root = await repo();
        const read = readOf(collection);
        const { plan } = await buildImportPlan(root, read, {
            ...KEEPS,
            scope: 'collection',
            workspaceId: 'shop',
            held: new Map(),
        });

        await applyImportPlan(root, 'shop', plan);

        await expect(isHere(root, door, arrivalsOf(read))).resolves.toBe(true);
    });

    it('finds an environment of the same route', async () => {
        const root = await repo();

        await writeEnvironment(root, 'shop', createEnvironment({ id: 'prod', name: 'Prod' }));

        await expect(
            isHere(root, door, arrivalsOf(readOf(placed('environment', 'prod')))),
        ).resolves.toBe(true);
    });
});
