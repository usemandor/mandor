import { collectionResourceOf, type ImportResource, type InteropRead } from '@mandor/interop-core';
import type { ImportDoor } from '@mandor/ipc';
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
import { createStandings } from '../../src/import/standings.js';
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

function variablesOf(value: string) {
    return [{ name: 'base', value, enabled: true, secret: false }];
}

function environment(name: string, value: string): ImportResource {
    return {
        ...placed('environment', name.toLowerCase()),
        name,
        fields: { name, variables: variablesOf(value) },
        origin: { kind: 'postman', sourceId: 'prod-of-orders' },
    };
}

/** Whether what stands there now has what is read. */
function isIn(
    root: string,
    read: InteropRead,
    door: ImportDoor = { scope: 'collection', workspaceId: 'shop' },
): Promise<boolean> {
    return isHere(root, door, arrivalsOf(read), createStandings());
}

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
            degradations: [{ code: 'channelParametersFilled', values: {} }],
        };
        const notes = notesOf(readOf(noted, noted), 'collection', KEEPS);

        expect(notes.map((note) => note.code)).toEqual([
            'channelParametersFilled',
            'collectionKeepsNoDescription',
        ]);
    });

    it('says of a collection the connections that the app has no place for', () => {
        const connection = { ...placed('connection', 'live'), fields: { url: 'wss://a.test' } };
        const codes = notesOf(readOf(collection, connection), 'collection', KEEPS).map(
            (note) => note.code,
        );

        expect(codes).toContain('leftOutConnections');
    });

    it('says a workspace holds nothing of a document it never took', async () => {
        const root = await repo();
        const read = readOf(collection);

        await expect(isIn(root, read)).resolves.toBe(false);
        await expect(isIn(root, read, { scope: 'workspace' })).resolves.toBe(false);
        await expect(isIn(root, read, { scope: 'collection', workspaceId: 'gone' })).resolves.toBe(
            false,
        );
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

        await expect(isIn(root, read)).resolves.toBe(true);
    });

    it('finds the environment of a document that brings no collection, by who wrote it', async () => {
        const root = await repo();
        const read = readOf(environment('Prod', 'mine'));
        const { origin } = environment('Prod', 'mine');
        const written = createEnvironment({ id: 'k3j2', name: 'Renamed' });

        await writeEnvironment(root, 'shop', createEnvironment({ id: 'prod', name: 'Prod' }));
        await expect(isIn(root, read)).resolves.toBe(false);

        await writeEnvironment(root, 'shop', { ...written, origin });
        await expect(isIn(root, read)).resolves.toBe(true);
    });

    it('finds one that already says all the document brings, whoever wrote it', async () => {
        const root = await repo();
        const read = readOf(environment('Prod', 'mine'));
        const same = createEnvironment({ id: 'k3j2', name: 'Prod' });

        await writeEnvironment(root, 'shop', { ...same, variables: variablesOf('mine') });

        await expect(isIn(root, read)).resolves.toBe(true);
        await expect(isIn(root, readOf(collection, ...read.resources))).resolves.toBe(false);
    });
});
