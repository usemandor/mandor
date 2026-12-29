import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createCollection } from '../../src/collection/create-collection.js';
import { writeItem } from '../../src/collection/write-item.js';
import { modelsOfWorkspace } from '../../src/export/models-of-workspace.js';
import { responsesOfWorkspace } from '../../src/export/responses-of-workspace.js';
import { workspaceDataOf } from '../../src/export/workspace-data-of.js';
import { createResponses } from '../../src/named-response/create-response.js';
import { writeRepoTree } from '../../src/repo/write-repo-tree.js';
import { createWorkspace } from '../../src/workspace/create-workspace.js';
import { WHOLE } from './support/ask.js';

let dir: string;

const NOT_FOUND = { name: 'NotFound', status: '404', contentType: 'application/json', body: '{}' };

beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'mandor-data-responses-'));
    await writeRepoTree(dir, 'Demo');
    await createWorkspace(dir, { id: 'tienda', name: 'Tienda', kind: 'sync' });
    await createCollection(dir, 'tienda', { id: 'pagos', name: 'Pagos' });
});

afterEach(async () => {
    await rm(dir, { recursive: true, maxRetries: 10, force: true });
});

async function examplesAsked(): Promise<unknown> {
    const data = await workspaceDataOf(dir, 'tienda', WHOLE);
    const item = data.collections[0]?.items[0];

    return item !== undefined && 'body' in item ? item.body['examples'] : undefined;
}

describe('the shared responses of a workspace that leaves', () => {
    it('are listed with what they answer, and none without them', async () => {
        await expect(responsesOfWorkspace(dir, 'tienda')).resolves.toEqual([]);

        await createResponses(dir, 'tienda', [NOT_FOUND]);

        await expect(responsesOfWorkspace(dir, 'tienda')).resolves.toEqual([NOT_FOUND]);
    });

    it('leave behind a file nobody can read, a response as a model', async () => {
        await createResponses(dir, 'tienda', [NOT_FOUND]);
        const models = join(dir, 'workspaces', 'tienda', 'models');

        await writeFile(join(models, 'Broken.response.yaml'), 'body: [');
        await writeFile(join(models, 'Broken.model.yaml'), 'schema: [');

        await expect(responsesOfWorkspace(dir, 'tienda')).resolves.toEqual([NOT_FOUND]);
        await expect(modelsOfWorkspace(dir, 'tienda')).resolves.toEqual([]);
    });

    it('answer each request that calls them, and leave one nobody has with no answer', async () => {
        await createResponses(dir, 'tienda', [NOT_FOUND]);
        await writeItem(dir, 'tienda', 'pagos/cobrar', {
            kind: 'request',
            name: 'cobrar',
            tags: [],
            body: { method: 'GET', url: '/', examples: [{ $ref: 'NotFound' }, { $ref: 'Gone' }] },
        });

        await expect(examplesAsked()).resolves.toEqual([
            { ...NOT_FOUND, $ref: 'NotFound' },
            { name: 'Gone', $ref: 'Gone', status: '', contentType: '', body: '' },
        ]);
    });
});
