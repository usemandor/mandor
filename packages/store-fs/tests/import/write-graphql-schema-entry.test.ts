import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { ImportPlanEntry } from '@mandor/interop-core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
    createWorkspace,
    listSavedGraphqlSchemas,
    readSavedGraphqlSchema,
    writeRepoTree,
} from '../../src/index.js';
import type { WritableEntry } from '../../src/import/writable-entry.js';
import { writeGraphqlSchemaEntry } from '../../src/import/write-graphql-schema-entry.js';
import { removeEntry, writeEntry } from '../../src/import/write-entry.js';

const origin = { kind: 'mandor', sourceId: 'tienda', fingerprint: 'f1' } as const;
const SDL = 'type Query {\r\n\tping: String \n}\n';

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-graphql-entry-'));

    await writeRepoTree(root, 'Demo');
    await createWorkspace(root, { id: 'tienda', name: 'Tienda', kind: 'sync' });
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

function entryOf(route: string, fields: Record<string, unknown>): WritableEntry {
    return {
        class: 'add',
        place: 'graphql-schema',
        route,
        name: 'Saga',
        selected: true,
        resource: {
            place: 'graphql-schema',
            itemKind: null,
            route: 'saga',
            name: 'Saga',
            fields,
            origin,
            degradations: [],
        },
    };
}

describe('writeGraphqlSchemaEntry', () => {
    it('writes the schema on the id the plan chose, its SDL whole, claimed by the import', async () => {
        await writeEntry(root, 'tienda', entryOf('saga-2', { name: 'Saga', sdl: SDL }));

        expect(await readSavedGraphqlSchema(root, 'tienda', 'saga-2', 1024)).toEqual({
            id: 'saga-2',
            name: 'Saga',
            sdl: SDL,
            origin,
        });
    });

    it('refuses a resource that carries no name or no SDL', async () => {
        await expect(
            writeGraphqlSchemaEntry(root, 'tienda', entryOf('saga', { name: 'Saga' })),
        ).rejects.toThrow(/no name or no SDL/u);
        await expect(
            writeGraphqlSchemaEntry(root, 'tienda', entryOf('saga', { sdl: SDL })),
        ).rejects.toThrow(/no name or no SDL/u);
    });

    it('takes away a schema the import no longer carries', async () => {
        const removal: ImportPlanEntry = {
            class: 'removal',
            place: 'graphql-schema',
            route: 'saga',
            name: 'Saga',
            resource: null,
            selected: true,
        };

        await writeEntry(root, 'tienda', entryOf('saga', { name: 'Saga', sdl: SDL }));
        await removeEntry(root, 'tienda', removal);

        expect((await listSavedGraphqlSchemas(root, 'tienda')).schemas).toEqual([]);
    });
});
