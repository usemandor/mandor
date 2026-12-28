import { mkdtemp, rm, stat, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { forgetListedItems } from '../../src/collection/listed-items.js';
import { fileStampOf } from '../../src/disk/file-stamp.js';
import { readTextOrNull } from '../../src/disk/read-text.js';
import {
    collectionDir,
    createWorkspace,
    distrustListed,
    readCollectionTree,
    writeRepoTree,
} from '../../src/index.js';
import { mountCollection, TWO_FOLDERS } from './support/mounted-collection.js';

vi.mock('../../src/disk/file-stamp.js', { spy: true });
vi.mock('../../src/disk/read-text.js', { spy: true });

const WORKSPACE = 'eventos-de-pagos';
const CHANGED = 'pedidos/pedido-creado.yaml';
const LEVELS = ['collections.yaml', 'collection.yaml', 'folder.yaml'];
/** Long past the moment a file written by a test counts as just written. */
const LATER_MS = 60_000;

let root: string;

/** How many item files were read since the last time it was asked. */
function read(): number {
    const files = vi.mocked(readTextOrNull).mock.calls.map(([path]) => path);

    vi.mocked(readTextOrNull).mockClear();

    return files.filter((path) => !LEVELS.some((level) => path.endsWith(level))).length;
}

async function namesShown(): Promise<string> {
    const { nodes } = await readCollectionTree(root, WORKSPACE);

    return JSON.stringify(nodes);
}

function fileOf(name: string): string {
    return join(collectionDir(root, WORKSPACE), name);
}

/** The same length of text and the same time of writing: only what the system notes tells. */
async function rewriteAsItWas(): Promise<void> {
    const file = fileOf(CHANGED);
    const { atime, mtime } = await stat(file);
    const text = (TWO_FOLDERS[CHANGED] ?? '').replace('Pedido creado', 'Pedido movido');

    await writeFile(file, text, 'utf8');
    await utimes(file, atime, mtime);
}

function later(): void {
    vi.setSystemTime(Date.now() + LATER_MS);
}

beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    root = await mkdtemp(join(tmpdir(), 'mandor-stamps-'));

    await writeRepoTree(root, 'Mi repo');
    await createWorkspace(root, { id: WORKSPACE, name: 'Eventos de pagos', kind: 'async' });
    await mountCollection(root, WORKSPACE, TWO_FOLDERS);
    await namesShown();
    read();
});

afterEach(async () => {
    vi.useRealTimers();
    forgetListedItems();
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

describe('listing again a collection whose files stand', () => {
    it('reads again the files written a moment before they were read', async () => {
        await namesShown();

        expect(read()).toBe(4);
    });

    it('reads no file that was not written since it settled', async () => {
        later();
        await namesShown();

        expect(read()).toBe(4);
        expect(await namesShown()).toContain('Pedido creado');
        expect(read()).toBe(0);
    });

    it('reads the one file that was written since', async () => {
        later();
        await namesShown();
        read();
        await writeFile(fileOf(CHANGED), 'kind: message\nname: Pedido nuevo\n', 'utf8');

        expect(await namesShown()).toContain('Pedido nuevo');
        expect(read()).toBe(1);
    });

    /** Nothing was made of it, so there is nothing to hold its stamp by. */
    it('reads again every time a file nobody can read, however long it has stood', async () => {
        await writeFile(fileOf(CHANGED), 'name: [', 'utf8');
        later();
        await namesShown();
        read();

        expect(await namesShown()).not.toContain('Pedido creado');
        expect(read()).toBe(1);
    });

    it('reads a file whose stamp the system does not give, though it has stood', async () => {
        later();
        await namesShown();
        read();
        vi.mocked(fileStampOf).mockResolvedValueOnce(undefined);

        expect(await namesShown()).toContain('Pedido creado');
        expect(read()).toBe(1);
    });

    it('sees a file rewritten with the same size and time of writing', async () => {
        later();
        await namesShown();
        await rewriteAsItWas();

        expect(await namesShown()).toContain('Pedido movido');
    });

    it('reads again a file the watcher names, and all that hangs from a folder it names', async () => {
        later();
        await namesShown();
        read();

        distrustListed([fileOf(CHANGED)]);
        await namesShown();

        expect(read()).toBe(1);

        distrustListed([join(collectionDir(root, WORKSPACE), 'envios')]);
        await namesShown();

        expect(read()).toBe(2);
    });
});
