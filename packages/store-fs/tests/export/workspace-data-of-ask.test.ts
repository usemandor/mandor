import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createCollection } from '../../src/collection/create-collection.js';
import { workspaceDataOf } from '../../src/export/workspace-data-of.js';
import { writeRepoTree } from '../../src/repo/write-repo-tree.js';
import { writeSavedGraphqlSchema } from '../../src/saved-graphql-schema/write-saved-graphql-schema.js';
import { SavedGraphqlSchemaTooLargeError } from '../../src/saved-graphql-schema/saved-graphql-schema-too-large-error.js';
import { createWorkspace } from '../../src/workspace/create-workspace.js';
import { writeDefaultEnvironment } from '../../src/workspace/write-default-environment.js';
import { WHOLE } from './support/ask.js';

let dir: string;

beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'mandor-data-ask-'));
    await writeRepoTree(dir, 'Demo');
    await createWorkspace(dir, { id: 'tienda', name: 'Tienda', kind: 'sync' });
    await createCollection(dir, 'tienda', { id: 'pagos', name: 'Pagos' });
    await createCollection(dir, 'tienda', { id: 'envios', name: 'Envios' });
});

afterEach(async () => {
    await rm(dir, { recursive: true, maxRetries: 10, force: true });
});

describe('workspaceDataOf: what the read is asked for', () => {
    it('reads every collection when none is named', async () => {
        const data = await workspaceDataOf(dir, 'tienda', WHOLE);

        expect(data.collections.map((collection) => collection.name)).toEqual(['Pagos', 'Envios']);
    });

    it('reads only the collection that is named', async () => {
        const data = await workspaceDataOf(dir, 'tienda', { ...WHOLE, collection: 'pagos' });

        expect(data.collections.map((collection) => collection.name)).toEqual(['Pagos']);
    });

    it('refuses a schema heavier than the limit it was given', async () => {
        await writeSavedGraphqlSchema(dir, 'tienda', {
            name: 'Grande',
            sdl: 'type Query { a: Int }',
        });

        await expect(workspaceDataOf(dir, 'tienda', { schemaBytes: 4 })).rejects.toBeInstanceOf(
            SavedGraphqlSchemaTooLargeError,
        );
    });

    it('says which environment the workspace takes when nobody chose one', async () => {
        await writeDefaultEnvironment(dir, 'tienda', 'prod');

        const data = await workspaceDataOf(dir, 'tienda', WHOLE);

        expect(data.defaultEnvironment).toBe('prod');
    });
});
