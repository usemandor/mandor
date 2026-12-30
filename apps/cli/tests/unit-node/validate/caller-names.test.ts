import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
    createCollection,
    createCollectionFolder,
    createCollectionItem,
    createConnection,
    createWorkspace,
    writeRepoTree,
} from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { callerNames } from '../../../src/validate/caller-names.js';

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-caller-names-'));
    await writeRepoTree(root, 'Local');
    await createWorkspace(root, { id: 'shop', name: 'Shop', kind: 'sync' });
    await createCollection(root, 'shop', { id: 'api', name: 'API' });
    await createCollectionFolder(root, 'shop', 'api', { id: 'orders', name: 'Orders' });
    await createCollectionItem(root, 'shop', 'api/orders', {
        id: 'list',
        kind: 'request',
        name: '/a',
        body: { method: 'GET', url: 'https://api.test/a' },
    });
    await createConnection(root, 'shop', {
        id: 'live',
        name: 'Live',
        transport: 'websocket',
        url: 'wss://shop.test/socket',
        headers: [],
    });
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

describe('what a finding calls the file that writes it', () => {
    it.each([
        ['collections/api/collection.yaml', 'Shop/API'],
        ['collections/api/orders/folder.yaml', 'Shop/API/Orders'],
        ['collections/api/orders/list.yaml', 'Shop/API/Orders/GET /a'],
        ['connections/live.yaml', 'Shop/Live'],
        ['models/Order.model.yaml', 'Order'],
        ['models/kept/Unauthorized.response.yaml', 'Unauthorized'],
        ['models/notes.yaml', 'workspaces/shop/models/notes.yaml'],
    ])('calls %s %s', async (file, called) => {
        const itemOf = await callerNames(root, { id: 'shop', name: 'Shop' });

        expect(itemOf(`workspaces/shop/${file}`)).toBe(called);
    });
});
