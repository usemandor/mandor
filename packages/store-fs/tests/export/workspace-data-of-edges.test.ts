import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createCollection } from '../../src/collection/create-collection.js';
import { writeFolderSettings } from '../../src/collection/write-folder-settings.js';
import { workspaceDataOf } from '../../src/export/workspace-data-of.js';
import { globalsFile } from '../../src/repo/repo-path.js';
import { writeRepoTree } from '../../src/repo/write-repo-tree.js';
import { createWorkspace } from '../../src/workspace/create-workspace.js';
import { workspaceFile } from '../../src/workspace/workspace-path.js';
import { WHOLE } from './support/ask.js';

let dir: string;

beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'mandor-data-edges-'));
    await writeRepoTree(dir, 'Demo');
    await createWorkspace(dir, { id: 'tienda', name: 'Tienda', kind: 'sync' });
    await createCollection(dir, 'tienda', { id: 'pagos', name: 'Pagos' });
});

afterEach(async () => {
    await rm(dir, { recursive: true, maxRetries: 10, force: true });
});

describe('what the read does with a file it cannot take', () => {
    it('reads the rest of the workspace when the globals of the origin are broken', async () => {
        await writeFile(globalsFile(dir), 'variables: [this is not a list', 'utf8');

        const data = await workspaceDataOf(dir, 'tienda', WHOLE);

        expect(data.globals).toEqual([]);
        expect(data.collections.map((collection) => collection.name)).toEqual(['Pagos']);
    });

    it('is known by its id, with no auth, when the file of the workspace cannot be read', async () => {
        await writeFile(workspaceFile(dir, 'tienda'), 'name: [broken', 'utf8');

        const data = await workspaceDataOf(dir, 'tienda', WHOLE);

        expect(data.name).toBe('tienda');
        expect(data.auth).toBeUndefined();
    });
});

describe('what a level says about itself', () => {
    it('carries the words, the variables, the headers and the scripts a level declares', async () => {
        await writeFolderSettings(dir, 'tienda', 'pagos', {
            description: 'Everything about paying',
            variables: [{ name: 'region', value: 'eu', enabled: true, secret: false }],
            headers: [{ key: 'X-Region', value: '{{region}}', enabled: true }],
            scripts: { onBeforeRequest: { source: 'mandor.set("a", 1)' } },
            auth: { type: 'bearer', token: 'de-la-coleccion' },
        });

        const [collection] = (await workspaceDataOf(dir, 'tienda', WHOLE)).collections;

        expect(collection?.settings).toEqual({
            description: 'Everything about paying',
            variables: [{ name: 'region', value: 'eu', enabled: true, secret: false }],
            auth: { type: 'bearer', token: 'de-la-coleccion' },
            headers: [{ key: 'X-Region', value: '{{region}}', enabled: true }],
            scripts: { onBeforeRequest: { source: 'mandor.set("a", 1)' } },
        });
    });

    it('says no auth, and leaves out what it does not declare, when a level defers to its parent', async () => {
        await writeFolderSettings(dir, 'tienda', 'pagos', { auth: { inherit: true } });

        const [collection] = (await workspaceDataOf(dir, 'tienda', WHOLE)).collections;

        expect(collection?.settings).toEqual({ variables: [], auth: undefined, headers: [] });
    });
});
