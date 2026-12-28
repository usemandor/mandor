import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { landExport } from '../../src/export/land-export.js';

type Entry = { path: string; text: string };

const NEVER = new AbortController().signal;
const FILE: Entry = { path: 'a.yml', text: 'one' };

let root: string;
let folder: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-export-faults-'));
    folder = join(root, 'chosen');

    await mkdir(folder);
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

/** The chosen folder goes away half way and a file takes its name. */
async function* cutByAFile(): AsyncIterable<Entry> {
    yield FILE;

    await rm(folder, { recursive: true, maxRetries: 10 });
    await writeFile(folder, '', 'utf8');

    throw new Error('the source failed');
}

async function* one(): AsyncIterable<Entry> {
    yield await Promise.resolve(FILE);
}

describe('an export the disk does not take', () => {
    it('says what cut it, not that its leftovers could not be removed', async () => {
        await expect(
            landExport({ kind: 'folder', folder, name: 'Pagos' }, cutByAFile(), NEVER),
        ).rejects.toThrow('the source failed');
    });

    it('fails on a name longer than the disk allows, and leaves nothing behind', async () => {
        const name = 'x'.repeat(300);

        await expect(landExport({ kind: 'folder', folder, name }, one(), NEVER)).rejects.toThrow(
            /ENAMETOOLONG|ENOENT/u,
        );
        expect(await readdir(folder)).toEqual([]);
    });
});
