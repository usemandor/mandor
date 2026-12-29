import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { ImportPlanEntry, ResourcePlace } from '@mandor/interop-core';

import {
    createWorkspace,
    readResponse,
    writeRepoTree,
    listEnvironments,
    readItem,
    readWorkspace,
    writeEnvironment,
    writeImportedWorkspace,
} from '../../src/index.js';
import { createResponses } from '../../src/named-response/create-response.js';
import { removeEntry, writeEntry } from '../../src/import/write-entry.js';
import type { WritableEntry } from '../../src/import/writable-entry.js';

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-write-places-'));

    await writeRepoTree(root, 'Demo');
    await createWorkspace(root, { id: 'pasarela', name: 'Pasarela', kind: 'async' });
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

const origin = { kind: 'asyncapi', sourceId: 'abc' } as const;

function itemOf(itemKind: string | null): WritableEntry {
    return {
        class: 'add',
        place: 'item',
        route: 'pedidos/registrarpedido',
        name: 'registrarPedido',
        selected: true,
        resource: {
            place: 'item',
            itemKind,
            route: 'pedidos/registrarpedido',
            name: 'registrarPedido',
            fields: {},
            origin,
            degradations: [],
        },
    };
}

function removalOf(place: ResourcePlace, route: string): ImportPlanEntry {
    return { class: 'removal', place, route, name: 'Prod', resource: null, selected: true };
}

describe('writeEntry of a kind other than a message', () => {
    it('writes the item with the kind its resource names', async () => {
        await writeEntry(root, 'pasarela', itemOf('request'));

        expect(await readItem(root, 'pasarela', 'pedidos/registrarpedido')).toMatchObject({
            kind: 'request',
            origin,
        });
    });

    it('refuses an item whose resource names no kind', async () => {
        await expect(writeEntry(root, 'pasarela', itemOf(null))).rejects.toThrow(/names no kind/);
    });
});

describe('removeEntry of what stands beside the collections', () => {
    it('takes away a shared response the document carries no more', async () => {
        const denied = { name: 'Denied', status: '401', contentType: '', body: '' };

        await createResponses(root, 'pasarela', [denied]);
        await removeEntry(root, 'pasarela', removalOf('response', 'Denied'));

        await expect(readResponse(root, 'pasarela', 'Denied')).rejects.toThrow('Denied');
    });

    it.each(['doc', 'environment', 'globals'] as const)(
        'refuses to take away what is not of a document: %s',
        async (place) => {
            await writeEnvironment(root, 'pasarela', { id: 'prod', name: 'Prod', variables: [] });

            await expect(removeEntry(root, 'pasarela', removalOf(place, 'prod'))).rejects.toThrow(
                /never removes prod/u,
            );
            expect((await listEnvironments(root, 'pasarela')).environments).toHaveLength(1);
        },
    );

    it('takes the auth and its origin out of the workspace file', async () => {
        await writeImportedWorkspace(
            root,
            'pasarela',
            { auth: { type: 'bearer', token: 't' } },
            origin,
        );

        await removeEntry(root, 'pasarela', removalOf('workspace', '.'));

        const read = await readWorkspace(root, 'pasarela');

        expect(read.ok && read.value.auth).toBeUndefined();
        expect(read.ok && read.value.importOrigin).toBeUndefined();
    });
});
