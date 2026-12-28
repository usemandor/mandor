import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { collectionDir, workspaceFile } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { unreadableAbove } from '../../src/collection/unreadable-chain.js';

let root: string;

function target(id: string) {
    return { id, name: id, trail: [], method: null };
}

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-chain-'));
    await mkdir(join(collectionDir(root, 'payments'), 'orders'), { recursive: true });
    await writeFile(
        join(collectionDir(root, 'payments'), 'orders', 'collection.yaml'),
        'name: [\n',
    );
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

describe('the levels above what a run sends that could not be read', () => {
    const above = () =>
        unreadableAbove({ root, workspaceId: 'payments' }, [
            target('orders/create'),
            target('orders/list'),
        ]);

    /** A workspace with no file has nothing to lose: it is not one that could not be read. */
    it('are named once each, and a level with no file is not one of them', async () => {
        await expect(above()).resolves.toEqual([
            expect.objectContaining({ id: 'orders', name: 'orders' }),
        ]);
    });

    it('count the workspace whose file is there and broken', async () => {
        await writeFile(workspaceFile(root, 'payments'), 'name: [\n');

        await expect(above()).resolves.toHaveLength(2);
    });
});
