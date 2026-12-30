// A request taken away between the listing and the reading, as another window can do. The disk is
// mocked to answer for it once and then no more.

import type * as Fs from 'node:fs/promises';

import { afterEach, describe, expect, it, vi } from 'vitest';

const gone = vi.hoisted(() => ({ file: 'gone.yaml', reads: 0 }));

vi.mock('node:fs/promises', async () => {
    const actual = await vi.importActual<typeof Fs>('node:fs/promises');

    return {
        ...actual,
        open: async (...args: Parameters<typeof actual.open>) => {
            if (String(args[0]).endsWith(gone.file) && args[1] === 'r') {
                gone.reads += 1;

                if (gone.reads > 1) {
                    throw Object.assign(new Error('gone'), { code: 'ENOENT' });
                }
            }

            return actual.open(...args);
        },
    };
});

import { addResponseToRequests } from '../../src/named-response/add-to-requests.js';
import { modelsWorkspace } from '../named-model/models-workspace.js';

const LIST = 'kind: request\nname: List orders\nmethod: GET\nurl: /orders\n';

let workspace: Awaited<ReturnType<typeof modelsWorkspace>>;

afterEach(async () => {
    await workspace.dispose();
});

describe('a shared response put on many requests', () => {
    it('passes over one taken away meanwhile and lands on the others', async () => {
        workspace = await modelsWorkspace({
            'workspace.yaml': 'name: Shop\n',
            'collections/shop/collection.yaml': 'name: Shop\n',
            'collections/shop/gone.yaml': LIST,
            'collections/shop/list.yaml': LIST,
        });
        const { root, read } = workspace;

        await expect(
            addResponseToRequests(root, 'w1', { name: 'NotFound', under: 'shop' }),
        ).resolves.toEqual({ paths: ['shop/list'], had: 1 });
        expect(await read('collections/shop/list.yaml')).toContain('$ref: NotFound');
    });
});
