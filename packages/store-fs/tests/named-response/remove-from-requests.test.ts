import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { addResponseToRequests } from '../../src/named-response/add-to-requests.js';
import { removeResponseFromRequests } from '../../src/named-response/remove-from-requests.js';
import { modelsWorkspace } from '../named-model/models-workspace.js';
import { CREATE, RESPONSES } from './shop-responses.js';

const LIST = 'kind: request\nname: List orders\nmethod: GET\nurl: /orders\n';

const FILES = { ...RESPONSES, 'collections/shop/list.yaml': LIST };

let workspace: Awaited<ReturnType<typeof modelsWorkspace>>;

beforeEach(async () => {
    workspace = await modelsWorkspace(FILES);
});

afterEach(async () => {
    await workspace.dispose();
});

describe('a shared response taken back off requests', () => {
    it('leaves each file as it was before the response was put on it', async () => {
        const { root, read } = workspace;
        const { paths } = await addResponseToRequests(root, 'w1', {
            name: 'Conflict',
            under: 'shop',
        });

        await removeResponseFromRequests(root, 'w1', { name: 'Conflict', paths: paths });

        expect(await read('collections/shop/list.yaml')).toBe(LIST);
        expect(await read('collections/shop/create.yaml')).toBe(CREATE);
    });

    it('takes only the call of that name, and only off the requests told', async () => {
        const { root, read } = workspace;

        await removeResponseFromRequests(root, 'w1', {
            name: 'NotFound',
            paths: ['shop/create', 'shop/list'],
        });

        expect(await read('collections/shop/create.yaml')).toBe(
            CREATE.replace('  - $ref: NotFound\n', ''),
        );
        expect(await read('collections/shop/get.yaml')).toContain('$ref: NotFound');
    });

    it('passes over a request that is there no more', async () => {
        const { root, read } = workspace;

        await removeResponseFromRequests(root, 'w1', {
            name: 'NotFound',
            paths: ['shop/gone', 'shop/create'],
        });

        expect(await read('collections/shop/create.yaml')).not.toContain('$ref: NotFound');
    });
});
