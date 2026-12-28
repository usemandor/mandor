import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { folderHoldsWork } from '../../src/collection/folder-holds-work.js';

const FOLDER = 'workspaces/pagos/collections/c1/folder.yaml';

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-holds-'));
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

async function put(name: string): Promise<void> {
    const file = join(root, dirname(FOLDER), name);

    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, 'name: x\n', 'utf8');
}

describe('whether a folder holds work (folder-holds-work)', () => {
    it('counts an item and a file further down', async () => {
        await put('f2/folder.yaml');

        await expect(folderHoldsWork(root, FOLDER)).resolves.toBe(true);
    });

    it('counts a doc', async () => {
        await put('notes.md');

        await expect(folderHoldsWork(root, FOLDER)).resolves.toBe(true);
    });

    it('counts neither its own file nor what is no file of the tree', async () => {
        await put('folder.yaml');
        await put('.DS_Store');

        await expect(folderHoldsWork(root, FOLDER)).resolves.toBe(false);
    });

    it('does not read as empty a folder it cannot list', async () => {
        await writeFile(join(root, 'ocupado'), 'x', 'utf8');

        await expect(folderHoldsWork(root, 'ocupado/folder.yaml')).rejects.toMatchObject({
            code: 'ENOTDIR',
        });
    });

    it('holds nothing when the folder is not there', async () => {
        await expect(folderHoldsWork(root, FOLDER)).resolves.toBe(false);
    });
});
