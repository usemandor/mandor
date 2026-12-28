import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { slugify } from '@mandor/schema';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
    createCollection,
    createCollectionItem,
    createWorkspace,
    readItem,
    writeRepoTree,
} from '../../src/index.js';

const WORKSPACE = 'pagos';

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-long-'));

    await writeRepoTree(root, 'Mi repo');
    await createWorkspace(root, { id: WORKSPACE, name: 'Pagos', kind: 'async' });
    await createCollection(root, WORKSPACE, { id: 'pedidos', name: 'Pedidos' });
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

/** Two items whose names share everything that fits: each must reach its own file. */
async function writtenAndRead(first: string, second: string): Promise<string[]> {
    const taken: string[] = [];
    const paths: string[] = [];

    for (const name of [first, second]) {
        const id = slugify(name, taken);

        taken.push(id);
        paths.push(
            await createCollectionItem(root, WORKSPACE, 'pedidos', { id, kind: 'message', name }),
        );
    }

    const read = await Promise.all(paths.map((path) => readItem(root, WORKSPACE, path)));

    return read.map((item) => item.name);
}

describe('a name longer than a file name', () => {
    it.each([
        ['249 bytes', 'a'.repeat(249)],
        ['250 bytes', 'a'.repeat(250)],
        ['251 bytes', 'a'.repeat(251)],
        ['400 bytes', 'a'.repeat(400)],
        ['accents', 'ά'.repeat(200)],
        ['letters of three bytes', '日'.repeat(150)],
    ])('is written and read with %s, twice over', async (_label, name) => {
        expect(await writtenAndRead(name, `${name}b`)).toEqual([name, `${name}b`]);
    });
});
