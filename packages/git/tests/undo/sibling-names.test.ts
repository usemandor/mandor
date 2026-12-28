import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { siblingNames } from '../../src/undo/sibling-names.js';

const WS = 'workspaces/shop';
const COL = `${WS}/collections/orders`;
const DOCS = `${WS}/docs`;

const FILES: Record<string, string> = {
    'workspaces/blog/workspace.yaml': 'name: Blog\n',
    [`${WS}/workspace.yaml`]: 'name: Tienda\n',
    [`${WS}/environments/qa.yaml`]: 'name: QA\n',
    [`${WS}/environments/dev.yaml`]: 'id: dev\n',
    [`${COL}/collection.yaml`]: 'name: Pedidos\n',
    [`${COL}/create.yaml`]: 'name: Crear\n',
    [`${COL}/outer/folder.yaml`]: 'name: Outer\n',
    [`${COL}/outer/list.yaml`]: 'name: Listar\n',
    [`${COL}/outer/inner/folder.yaml`]: 'name: Inner\n',
    [`${DOCS}/api/folder.yaml`]: 'name: api\n',
    [`${DOCS}/api/errors.md`]: '---\ntitle: Errors\n---\n',
    [`${DOCS}/api/v2/folder.yaml`]: 'name: v2\n',
};

let root = '';

beforeAll(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-git-'));

    for (const [path, text] of Object.entries(FILES)) {
        await mkdir(dirname(join(root, path)), { recursive: true });
        await writeFile(join(root, path), text, 'utf8');
    }
});

afterAll(() => rm(root, { recursive: true, maxRetries: 10, force: true }));

async function taken(path: string, gone: string[] = []): Promise<string[]> {
    return (await siblingNames(root, path, new Set(gone))).toSorted();
}

describe('the names taken where a thing is', () => {
    it('counts requests and folders of one level as one list, not what holds them', async () => {
        expect(await taken(`${COL}/new.yaml`)).toEqual(['Crear', 'Outer']);
        expect(await taken(`${COL}/outer/new.yaml`)).toEqual(['Inner', 'Listar']);
        expect(await taken(`${COL}/new/folder.yaml`)).toEqual(['Crear', 'Outer']);
    });

    it('never counts the folder a folder sits in', async () => {
        expect(await taken(`${COL}/outer/new/folder.yaml`)).toEqual(['Inner', 'Listar']);
        expect(await taken(`${DOCS}/api/new/folder.yaml`)).toEqual(['v2']);
    });

    it('takes neither its own name nor the one of what is leaving', async () => {
        expect(await taken(`${COL}/create.yaml`)).toEqual(['Outer']);
        expect(await taken(`${COL}/new.yaml`, [`${COL}/create.yaml`])).toEqual(['Outer']);
    });

    it('reads the workspaces, environments and docs beside one', async () => {
        expect(await taken('workspaces/new/workspace.yaml')).toEqual(['Blog', 'Tienda']);
        expect(await taken(`${WS}/environments/new.yaml`)).toEqual(['QA']);
        expect(await taken(`${DOCS}/api/new.md`)).toEqual(['Errors']);
    });

    it('takes no name from a folder that has no file of its own', async () => {
        await mkdir(join(root, `${COL}/outer/inner/bare`), { recursive: true });

        expect(await taken(`${COL}/outer/inner/new/folder.yaml`)).toEqual([]);
    });

    it('takes none where nothing is yet', async () => {
        expect(await taken(`${COL}/gone/deeper/new.yaml`)).toEqual([]);
    });
});
