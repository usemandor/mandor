import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { parseRequestItem, requestItemBody } from '@mandor/schema';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { itemFile } from '../../src/collection/collection-path.js';
import { editItem } from '../../src/collection/edit-item.js';
import { ChangedOnDiskError } from '../../src/disk/changed-on-disk-error.js';
import { contentHashOf } from '../../src/disk/content-hash.js';
import {
    createCollection,
    createCollectionItem,
    createWorkspace,
    writeRepoTree,
} from '../../src/index.js';

const WORKSPACE = 'tienda';
const PATH = 'pedidos/crear';

let root: string;
let file: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-edit-item-'));
    file = itemFile(root, WORKSPACE, PATH);

    await writeRepoTree(root, 'Mi repo');
    await createWorkspace(root, { id: WORKSPACE, name: 'Tienda', kind: 'sync' });
    await createCollection(root, WORKSPACE, { id: 'pedidos', name: 'Pedidos' });
    await createCollectionItem(root, WORKSPACE, 'pedidos', {
        id: 'crear',
        kind: 'request',
        name: 'Crear',
    });
    await writeFile(file, `# a mano\n${await readFile(file, 'utf8')}retries: 3\n`);
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

describe('editing an item that must not have changed since it was read', () => {
    it('writes the change inside the file and answers the item with the hash of its new text', async () => {
        const edited = await editItem(root, WORKSPACE, PATH, {
            expectedHash: contentHashOf(await readFile(file, 'utf8')),
            change: (item) => ({ ...item, name: 'Crear pedido', body: { method: 'POST' } }),
        });
        const written = await readFile(file, 'utf8');

        expect(edited).toEqual({
            value: {
                kind: 'request',
                name: 'Crear pedido',
                tags: [],
                body: { retries: 3, method: 'POST' },
            },
            hash: contentHashOf(written),
        });
        expect(written).toContain('# a mano');
    });

    it('hands the change the item as the file holds it', async () => {
        const seen: unknown[] = [];

        await editItem(root, WORKSPACE, PATH, {
            expectedHash: contentHashOf(await readFile(file, 'utf8')),
            change: (item) => {
                seen.push(item);

                return item;
            },
        });

        expect(seen).toEqual([{ kind: 'request', name: 'Crear', tags: [], body: { retries: 3 } }]);
    });

    /** The app saved in between: its words stay, and the edit asks to be made again. */
    it('writes nothing when another writer changed the file since', async () => {
        const read = await readFile(file, 'utf8');

        await writeFile(file, read.replace('Crear', 'Crear (app)'));

        await expect(
            editItem(root, WORKSPACE, PATH, {
                expectedHash: contentHashOf(read),
                change: (item) => ({ ...item, name: 'Crear pedido' }),
            }),
        ).rejects.toBeInstanceOf(ChangedOnDiskError);
        expect(await readFile(file, 'utf8')).toContain('Crear (app)');
    });
});

describe('a request with response headers an earlier release wrote', () => {
    const earlier = [
        'kind: request',
        'name: Crear',
        'method: POST',
        'url: /pedidos # a mano',
        'examples:',
        '  - name: Creado',
        "    status: '201'",
        '    contentType: application/json',
        "    body: '{}'",
        '    headers:',
        '      - - Location',
        '        - /pedidos/1',
        'settings: {}',
        '',
    ].join('\n');

    it('is saved as it was but for what the person changed', async () => {
        await writeFile(file, earlier);

        await editItem(root, WORKSPACE, PATH, {
            expectedHash: contentHashOf(earlier),
            change: (item) => ({
                ...item,
                body: { ...item.body, ...requestItemBody(parseRequestItem(item)), url: '/orders' },
            }),
        });

        await expect(readFile(file, 'utf8')).resolves.toBe(
            earlier.replace('/pedidos # a mano', '/orders # a mano'),
        );
    });
});
