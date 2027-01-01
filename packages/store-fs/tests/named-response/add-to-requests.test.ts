import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { addResponseToRequests } from '../../src/named-response/add-to-requests.js';
import { modelsWorkspace } from '../named-model/models-workspace.js';
import { RESPONSES } from './shop-responses.js';

const LIST = [
    '# written by hand',
    'kind: request',
    'name: List orders',
    'method: GET',
    'url: /orders',
    '',
].join('\n');

const NOTE = 'kind: note\nname: A note\n';

const GRPC = [
    'kind: grpc',
    'name: Get order',
    'url: localhost:50051',
    'grpc:',
    '  method: shop.Orders/Get',
    "  message: '{}'",
    '',
].join('\n');

const FILES = {
    ...RESPONSES,
    'collections/shop/admin/folder.yaml': 'name: Admin\n',
    'collections/shop/admin/list.yaml': LIST,
    'collections/shop/admin/note.yaml': NOTE,
    'collections/other/collection.yaml': 'name: Other\n',
    'collections/other/list.yaml': LIST,
    'collections/rpc/collection.yaml': 'name: Rpc\n',
    'collections/rpc/get.yaml': GRPC,
};

let workspace: Awaited<ReturnType<typeof modelsWorkspace>>;

beforeEach(async () => {
    workspace = await modelsWorkspace(FILES);
});

afterEach(async () => {
    await workspace.dispose();
});

describe('a shared response put on many requests', () => {
    it('is called by every request of a collection, once each', async () => {
        const { root, read } = workspace;

        await expect(
            addResponseToRequests(root, 'w1', { name: 'NotFound', under: 'shop' }),
        ).resolves.toEqual({
            paths: ['shop/admin/list'],
            had: 2,
        });
        expect(await read('collections/shop/admin/list.yaml')).toBe(
            `${LIST}examples:\n  - $ref: NotFound\n`,
        );
        expect(await read('collections/shop/admin/note.yaml')).toBe(NOTE);
        expect(await read('collections/other/list.yaml')).toBe(LIST);
    });

    it('is called by a gRPC request too, which answers like any other', async () => {
        const { root, read } = workspace;

        await expect(
            addResponseToRequests(root, 'w1', { name: 'NotFound', under: 'rpc' }),
        ).resolves.toEqual({ paths: ['rpc/get'], had: 0 });
        expect(await read('collections/rpc/get.yaml')).toBe(
            `${GRPC}examples:\n  - $ref: NotFound\n`,
        );
    });

    it('keeps the examples a request has, and goes after them', async () => {
        const { root, read } = workspace;

        await expect(
            addResponseToRequests(root, 'w1', { name: 'Conflict', under: 'shop/create' }),
        ).resolves.toEqual({ paths: ['shop/create'], had: 0 });
        expect(await read('collections/shop/create.yaml')).toContain(
            '  - $ref: Gone\n  - $ref: Conflict\n',
        );
    });

    it('reaches only what is under the folder that was named', async () => {
        const { root } = workspace;

        await expect(
            addResponseToRequests(root, 'w1', { name: 'NotFound', under: 'shop/admin' }),
        ).resolves.toEqual({
            paths: ['shop/admin/list'],
            had: 0,
        });
        await expect(
            addResponseToRequests(root, 'w1', { name: 'NotFound', under: 'nowhere' }),
        ).resolves.toEqual({
            paths: [],
            had: 0,
        });
    });
});
