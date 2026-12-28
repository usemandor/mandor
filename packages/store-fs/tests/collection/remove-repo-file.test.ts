import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { removeRepoFile } from '../../src/collection/remove-repo-file.js';
import { fileExists } from '../../src/disk/file-exists.js';

const COLLECTIONS = 'workspaces/pagos/collections';

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-remove-file-'));
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

async function put(...paths: string[]): Promise<void> {
    for (const path of paths) {
        await mkdir(dirname(join(root, path)), { recursive: true });
        await writeFile(join(root, path), 'name: x\n', 'utf8');
    }
}

function there(path: string): Promise<boolean> {
    return fileExists(join(root, path));
}

describe('removing one file of the repo (remove-repo-file)', () => {
    it('takes the folders it leaves empty, up to collections, which stays', async () => {
        await put(`${COLLECTIONS}/c1/f2/i.yaml`);

        await removeRepoFile(root, `${COLLECTIONS}/c1/f2/i.yaml`);

        expect(await there(`${COLLECTIONS}/c1`)).toBe(false);
        expect(await there(COLLECTIONS)).toBe(true);
    });

    it('leaves a folder that still holds something', async () => {
        await put(`${COLLECTIONS}/c1/f2/i.yaml`, `${COLLECTIONS}/c1/collection.yaml`);

        await removeRepoFile(root, `${COLLECTIONS}/c1/f2/i.yaml`);

        expect(await there(`${COLLECTIONS}/c1/f2`)).toBe(false);
        expect(await there(`${COLLECTIONS}/c1/collection.yaml`)).toBe(true);
    });

    it('prunes above a file that was already gone', async () => {
        await mkdir(join(root, `${COLLECTIONS}/c1/f2`), { recursive: true });

        await removeRepoFile(root, `${COLLECTIONS}/c1/f2/i.yaml`);

        expect(await there(`${COLLECTIONS}/c1`)).toBe(false);
    });

    it('prunes nothing outside a collection', async () => {
        await put('workspaces/pagos/docs/notes.md');

        await removeRepoFile(root, 'workspaces/pagos/docs/notes.md');

        expect(await there('workspaces/pagos/docs/notes.md')).toBe(false);
        expect(await there('workspaces/pagos/docs')).toBe(true);
    });
});
