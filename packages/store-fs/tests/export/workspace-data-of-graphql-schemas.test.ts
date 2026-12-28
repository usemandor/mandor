import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { workspaceDataOf } from '../../src/export/workspace-data-of.js';
import { writeRepoTree } from '../../src/repo/write-repo-tree.js';
import { writeSavedGraphqlSchema } from '../../src/saved-graphql-schema/write-saved-graphql-schema.js';
import { createWorkspace } from '../../src/workspace/create-workspace.js';
import { WHOLE } from './support/ask.js';

let dir: string;

beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'mandor-data-graphql-'));
    await writeRepoTree(dir, 'Demo');
    await createWorkspace(dir, { id: 'tienda', name: 'Tienda', kind: 'sync' });
});

afterEach(async () => {
    await rm(dir, { recursive: true, maxRetries: 10, force: true });
});

describe('the GraphQL schemas of a workspace as the codec receives them', () => {
    it('reads each schema with its SDL exactly as it sits on disk, sorted by name', async () => {
        const sdl = 'type Query {\r\n\tping: String \n}\n';
        const saga = await writeSavedGraphqlSchema(dir, 'tienda', { name: 'Saga', sdl });
        const alta = await writeSavedGraphqlSchema(dir, 'tienda', {
            name: 'Alta',
            sdl: 'scalar A',
        });

        const data = await workspaceDataOf(dir, 'tienda', WHOLE);

        expect(data.graphqlSchemas).toEqual([
            { id: alta.id, name: 'Alta', sdl: 'scalar A' },
            { id: saga.id, name: 'Saga', sdl },
        ]);
    });

    it('has no schemas for a workspace that never kept one', async () => {
        const data = await workspaceDataOf(dir, 'tienda', WHOLE);

        expect(data.graphqlSchemas).toEqual([]);
    });
});
