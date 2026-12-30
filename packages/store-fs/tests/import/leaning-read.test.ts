import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { ImportResource, InteropRead } from '@mandor/interop-core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { applyImportPlan, createWorkspace, writeRepoTree } from '../../src/index.js';
import { readTaken } from '../../src/import/leaning-read.js';
import { adding, collection, item, of } from './shop-import.js';

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-leaning-'));

    await writeRepoTree(root, 'Demo');
    await createWorkspace(root, { id: 'shop', name: 'Shop', kind: 'sync' });
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

function environment(): ImportResource {
    const fields = { name: 'default', variables: [] };

    return of({ place: 'environment', route: 'default', name: 'default', fields }, 'hash');
}

const ALONE = [collection(), item('api/list', 'http://a.test/l')];

const LEANING = [environment(), collection(), item('api/list', '{{baseUrl}}/l')];

const READ: InteropRead = { name: 'API', resources: ALONE, leaning: LEANING };

const ASKED = { read: READ, scope: 'collection' };

describe('the read a plan takes', () => {
    const inside = { scope: 'collection', workspaceId: 'shop' } as const;

    it('is the one asked for where this document wrote nothing above its requests', async () => {
        await expect(readTaken(root, READ, inside)).resolves.toEqual(ASKED);
    });

    it('leans on the workspace where this document wrote its environment', async () => {
        await applyImportPlan(root, 'shop', adding(environment()));

        await expect(readTaken(root, READ, inside)).resolves.toEqual({
            read: { name: 'API', resources: LEANING },
            scope: 'workspace',
        });
    });

    it('stays as asked for a copy, and for a workspace that is not there yet', async () => {
        await applyImportPlan(root, 'shop', adding(environment()));

        const asks = [{ ...inside, as: () => [] }, { scope: 'collection' as const }];

        for (const ask of asks) {
            await expect(readTaken(root, READ, ask)).resolves.toEqual(ASKED);
        }
    });
});
