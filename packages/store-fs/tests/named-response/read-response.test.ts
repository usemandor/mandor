import { writeFile } from 'node:fs/promises';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { editItem } from '../../src/collection/edit-item.js';
import { readItem } from '../../src/collection/read-item.js';
import { writeItem } from '../../src/collection/write-item.js';
import { contentHashOf } from '../../src/disk/content-hash.js';
import { FileReadError } from '../../src/disk/file-read-error.js';
import { unreadableModels } from '../../src/named-model/read-model.js';
import {
    readResponse,
    readResponseContents,
    withResponsesOnDisk,
} from '../../src/named-response/read-response.js';
import { modelsWorkspace } from '../named-model/models-workspace.js';
import { CREATE, RESPONSES } from './shop-responses.js';

const PATH = 'shop/create';
const SHARED = { name: 'NotFound', $ref: 'NotFound', status: '404' };

let workspace: Awaited<ReturnType<typeof modelsWorkspace>>;

beforeEach(async () => {
    workspace = await modelsWorkspace(RESPONSES);
});

afterEach(async () => {
    await workspace.dispose();
});

describe('a shared response, read', () => {
    it('is found by its name in whichever folder holds it', async () => {
        const { root } = workspace;

        await expect(readResponse(root, 'w1', 'Conflict')).resolves.toEqual(
            expect.objectContaining({ name: 'Conflict', folder: 'errors', status: '409' }),
        );
        await expect(readResponse(root, 'w1', 'Nobody')).rejects.toThrow('Nobody');
    });

    it('is refused as unreadable, not as missing, when its file cannot be read', async () => {
        const { root, at } = workspace;

        await writeFile(at('models/Broken.response.yaml'), 'body: [');

        await expect(readResponse(root, 'w1', 'Broken')).rejects.toThrow(FileReadError);

        const unread = await unreadableModels(root, 'w1');

        expect(unread.map(({ path }) => path)).toEqual([at('models/Broken.response.yaml')]);
    });

    it('is in the set of the workspace unless nobody can read it', async () => {
        const { root, at } = workspace;

        await writeFile(at('models/errors/NotFound.response.yaml'), 'body: [');

        const read = await readResponseContents(root, 'w1');

        expect([...read.keys()].toSorted()).toEqual(['Conflict', 'NotFound']);
        expect(read.get('NotFound')?.status).toBe('404');
    });
});

describe('a request that calls shared responses', () => {
    it('is read with them answered, and one that is not there stays a name', async () => {
        const item = await readItem(workspace.root, 'w1', PATH);

        expect(item.body['examples']).toEqual([
            expect.objectContaining({ name: 'Created', status: '201' }),
            expect.objectContaining(SHARED),
            expect.objectContaining({ name: 'Gone', $ref: 'Gone', status: '' }),
        ]);
    });

    it('is written back with their names and no more', async () => {
        const { root, read } = workspace;

        await writeItem(root, 'w1', PATH, await readItem(root, 'w1', PATH));

        expect(await read('collections/shop/create.yaml')).toBe(CREATE);

        const edited = await editItem(root, 'w1', PATH, {
            expectedHash: contentHashOf(CREATE),
            change: (item) => ({ ...item, name: 'Create' }),
        });

        expect(edited.value.body['examples']).toEqual(
            expect.arrayContaining([expect.objectContaining(SHARED)]),
        );
        expect(await read('collections/shop/create.yaml')).toBe(
            CREATE.replace('name: Create order', 'name: Create'),
        );
    });

    it('reads nothing when it calls none', async () => {
        const item = await readItem(workspace.root, 'w1', PATH);
        const own = { ...item, body: { ...item.body, examples: [] } };

        await expect(withResponsesOnDisk(workspace.root, 'w1', own)).resolves.toBe(own);
    });
});
