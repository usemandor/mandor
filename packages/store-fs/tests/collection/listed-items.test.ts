import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { type CollectionSetNode, parseCollectionItem } from '@mandor/schema';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { forgetListedItems } from '../../src/collection/listed-items.js';
import {
    collectionDir,
    createWorkspace,
    deleteWorkspace,
    emptyRepo,
    readCollectionsOf,
    readCollectionTree,
    writeRepoTree,
} from '../../src/index.js';
import { mountCollection, TWO_FOLDERS } from './support/mounted-collection.js';

vi.mock('@mandor/schema', { spy: true });

const WORKSPACE = 'eventos-de-pagos';
const OTHER = 'envios';
const CHANGED = 'pedidos/pedido-creado.yaml';

let root: string;

/** How many items the last reads had to parse. */
function parsed(): number {
    const { length } = vi.mocked(parseCollectionItem).mock.calls;

    vi.mocked(parseCollectionItem).mockClear();

    return length;
}

async function namesOf(workspaceId: string = WORKSPACE): Promise<string[]> {
    const { nodes } = await readCollectionTree(root, workspaceId);

    return (nodes as CollectionSetNode[]).flatMap((node) => node.children.map(({ name }) => name));
}

async function warned(): Promise<string[]> {
    const { warnings } = await readCollectionTree(root, WORKSPACE);

    return warnings.map(({ path }) => path);
}

function write(name: string, text: string): Promise<void> {
    return writeFile(join(collectionDir(root, WORKSPACE), name), text, 'utf8');
}

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-listed-'));

    await writeRepoTree(root, 'Mi repo');
    await createWorkspace(root, { id: WORKSPACE, name: 'Eventos de pagos', kind: 'async' });
    await createWorkspace(root, { id: OTHER, name: 'Envios', kind: 'async' });
    await mountCollection(root, WORKSPACE, TWO_FOLDERS);
    await namesOf();
    parsed();
});

afterEach(async () => {
    forgetListedItems();
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

describe('listing again a collection that was listed', () => {
    it('parses no item whose text is the same', async () => {
        const names = await namesOf();

        expect(names).toHaveLength(4);
        expect(parsed()).toBe(0);
    });

    it('parses the one item that changed, from wherever it was edited', async () => {
        await write(CHANGED, 'kind: message\nname: Pedido nuevo\n');

        expect(await namesOf()).toContain('Pedido nuevo');
        expect(parsed()).toBe(1);
    });

    it('warns of an item that stopped reading, every time, and shows no old node', async () => {
        await write(CHANGED, 'name: [');

        const broken = [join(collectionDir(root, WORKSPACE), CHANGED)];

        expect(await warned()).toEqual(broken);
        expect(await warned()).toEqual(broken);
        expect(await namesOf()).not.toContain('Pedido creado');
    });

    it('lets go of an item whose file went', async () => {
        const file = join(collectionDir(root, WORKSPACE), CHANGED);

        await rm(file);

        expect(await namesOf()).not.toContain('Pedido creado');

        await write(CHANGED, TWO_FOLDERS[CHANGED] ?? '');
        parsed();
        await namesOf();

        expect(parsed()).toBe(1);
    });

    it('keeps what it has of the collections a partial read did not ask for', async () => {
        await readCollectionsOf(root, WORKSPACE, (name) => name === 'envios');
        await namesOf();

        expect(parsed()).toBe(0);
    });

    it('lets go of everything once another workspace is listed', async () => {
        await namesOf(OTHER);
        await namesOf();

        expect(parsed()).toBe(4);
    });

    it('lets go of everything when the origin is left', async () => {
        forgetListedItems();
        await namesOf();

        expect(parsed()).toBe(4);
    });

    it('keeps nothing of a listing still running when all was let go', async () => {
        const running = namesOf();

        forgetListedItems();
        await running;
        parsed();
        await namesOf();

        expect(parsed()).toBe(4);
    });

    it('lets go of everything when the origin is emptied', async () => {
        await emptyRepo(root);
        await createWorkspace(root, { id: WORKSPACE, name: 'Eventos de pagos', kind: 'async' });
        await mountCollection(root, WORKSPACE, TWO_FOLDERS);
        await namesOf();

        expect(parsed()).toBe(4);
    });

    it('lets go of everything of a workspace that is deleted', async () => {
        await deleteWorkspace(root, WORKSPACE);
        await createWorkspace(root, { id: WORKSPACE, name: 'Eventos de pagos', kind: 'async' });
        await mountCollection(root, WORKSPACE, TWO_FOLDERS);
        await namesOf();

        expect(parsed()).toBe(4);
    });
});
