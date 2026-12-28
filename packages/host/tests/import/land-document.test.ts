import { readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';

import {
    inTurn,
    readCollectionTree,
    readItem,
    readModelSchemas,
    standingCollections,
    writeItem,
} from '@mandor/store-fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { fixtureFormat } from '../interop/fixture-format.js';
import { tempRepo } from '../repo/support/temp-repo.js';
import {
    calledModel,
    deskOf,
    documentText,
    environment,
    seedShop,
    SHOP_DOOR,
    type Desk,
} from './support/landing.js';

vi.mock('electron', async () => ({
    safeStorage: (await import('../support/safe-storage-double.js')).safeStorageDouble(),
}));

const repo = tempRepo();

let desk: Desk;

beforeEach(async () => {
    await seedShop(repo.root());
    desk = deskOf(repo.root());
});

async function collections(workspaceId = 'shop'): Promise<string[]> {
    const standing = await standingCollections(repo.root(), workspaceId);

    return standing.map((collection) => collection.name).sort();
}

async function itemsOf(workspaceId = 'shop'): Promise<number> {
    const folder = join(repo.root(), 'workspaces', workspaceId, 'collections');
    const names = await readdir(folder, { recursive: true });

    return (
        names.filter((name) => name.endsWith('.yaml') && basename(name) !== 'collection.yaml')
            .length - names.filter((name) => basename(name) === 'collections.yaml').length
    );
}

/** The commits are made behind the landings: they are done once the tree is clean. */
async function committed(): Promise<void> {
    await vi.waitFor(
        async () => {
            await expect(repo.dirty()).resolves.toBe('');
        },
        { timeout: 20_000, interval: 50 },
    );
}

async function workspaces(): Promise<string[]> {
    return readdir(join(repo.root(), 'workspaces'));
}

/** Twenty six documents, one that cannot be read and one that fails as it is written. */
function manyWithTwoBad(): Record<string, string> {
    const files: Record<string, string> = {
        'broken.json': '{"resources": [',
        'late.json': documentText('Late', [5]),
    };

    for (let count = 10; count < 36; count += 1) {
        files[`${String(count)}.json`] = documentText(`Api ${String(count)}`);
    }

    return files;
}

describe('writing the documents of the list', () => {
    it('writes each one whole, commits it and says where it landed', async () => {
        await desk.add({
            'one.json': documentText('Orders', ['https://a.test', 'https://b.test']),
        });

        const [row] = await desk.start();

        expect(row).toMatchObject({ state: 'done', written: { done: 3, total: 3 } });
        expect(row?.landed?.workspaceId).toBe('shop');
        await expect(collections()).resolves.toEqual(['Orders']);
        await expect(itemsOf()).resolves.toBe(2);
        await committed();
        await expect(repo.subjects()).resolves.toContain('import document Orders');
        await expect(readdir(join(repo.root(), '.mandor', 'import'))).resolves.toEqual([]);
    });

    it('writes many, tells what failed, takes it again and keeps a save made meanwhile', async () => {
        await desk.add(manyWithTwoBad());
        const writing = desk.start();
        const note = join(repo.root(), 'note.txt');

        await inTurn(repo.root(), () => writeFile(note, 'mine', 'utf8'));

        expect(desk.imports.tray.rows().some((row) => row.state === 'waiting')).toBe(true);

        const rows = await writing;
        const failed = rows.find((row) => row.state === 'failed');

        expect(rows.filter((row) => row.state === 'done')).toHaveLength(26);
        expect(rows.filter((row) => row.state === 'unreadable')).toHaveLength(1);
        expect(failed).toMatchObject({ name: 'Late', problem: { code: 'failed' } });
        await expect(collections()).resolves.not.toContain('Late');

        await writeFile(join(desk.folder(), 'late.json'), documentText('Late'), 'utf8');
        desk.imports.queue.retry(failed?.id ?? '');
        await desk.settled();

        await expect(collections()).resolves.toHaveLength(27);
        await expect(itemsOf()).resolves.toBe(27);
        await expect(readFile(note, 'utf8')).resolves.toBe('mine');
    });

    it('leaves the collections in the order of the list, whatever each one weighs', async () => {
        const heavy = Array.from({ length: 200 }, (_, each) => `https://a.test/${String(each)}`);

        await desk.add({
            'a.json': documentText('First', heavy),
            'b.json': documentText('Second'),
            'c.json': documentText('Third'),
            'd.json': documentText('Fourth'),
        });
        await desk.start();

        const { nodes } = await readCollectionTree(repo.root(), 'shop');

        expect(nodes.map((node) => node.name)).toEqual(['First', 'Second', 'Third', 'Fourth']);
    });

    it('tells apart the models of documents landed together, and each request calls its own', async () => {
        await desk.add({
            'a.json': documentText('First', [], calledModel('First', 'Pet', { type: 'object' })),
            'b.json': documentText('Second', [], calledModel('Second', 'Pet', { type: 'string' })),
        });
        await desk.start();

        const models = await readModelSchemas(repo.root(), 'shop');
        const [first, second] = await standingCollections(repo.root(), 'shop');
        const calls = await Promise.all(
            [first, second].map(async (collection) => {
                const item = `${collection?.route ?? ''}/create`;
                const { body } = await readItem(repo.root(), 'shop', item);

                return body['schema'];
            }),
        );

        expect([...models.keys()].sort()).toEqual(['Pet', 'Pet-2']);
        expect(calls).toEqual(['{"$ref":"Pet"}', '{"$ref":"Pet-2"}']);
    });

    it('brings a document in again the way it was asked', async () => {
        const text = documentText('Orders', ['https://a.test']);

        await desk.add({ 'one.json': text });
        await desk.start();

        const [{ route } = { route: '' }] = await standingCollections(repo.root(), 'shop');
        const item = `${route}/request-0`;
        const mine = await readItem(repo.root(), 'shop', item);

        await writeItem(repo.root(), 'shop', item, { ...mine, name: 'Mine' });
        await desk.add({ 'two.json': text });

        await expect(desk.start('update')).resolves.toMatchObject([
            { state: 'done' },
            { state: 'done', here: true },
        ]);
        await expect(readItem(repo.root(), 'shop', item)).resolves.toMatchObject({ name: 'Mine' });
        await expect(collections()).resolves.toEqual(['Orders']);

        await desk.add({ 'three.json': text });
        await desk.start('replace');
        await expect(readItem(repo.root(), 'shop', item)).resolves.toMatchObject({
            name: 'request-0',
        });

        await desk.add({ 'four.json': text });
        await desk.start('copy');
        await desk.add({ 'five.json': text });
        await desk.start('copy');

        await expect(collections()).resolves.toEqual([
            'Orders',
            'Orders (copy 2)',
            'Orders (copy)',
        ]);
    });

    it('writes two of one source and one name as two collections', async () => {
        const text = documentText('Orders');

        await desk.add({ 'one.json': text, 'two.json': text });
        const rows = await desk.start();

        expect(rows.map((row) => row.state)).toEqual(['done', 'done']);
        await expect(collections()).resolves.toEqual(['Orders', 'Orders']);
    });

    it('makes one workspace for a folder, named after it, with what lands', async () => {
        await desk.add(
            {
                'bad.json': documentText('Bad', [5]),
                'one.json': documentText('One', ['https://a.test'], [environment('One', 'prod')]),
                'two.json': documentText('Two', ['https://a.test'], [environment('Two', 'prod')]),
            },
            { scope: 'workspace' },
        );
        const rows = await desk.start();

        expect(rows.map((row) => row.state).sort()).toEqual(['done', 'done', 'failed']);

        const made = (await workspaces()).filter((id) => id !== 'shop');
        const [id = ''] = made;

        expect(made).toHaveLength(1);
        await expect(
            readFile(join(repo.root(), 'workspaces', id, 'workspace.yaml'), 'utf8'),
        ).resolves.toContain('name: picked');
        await expect(collections(id)).resolves.toEqual(['One', 'Two']);
        await committed();
    });

    it('makes the workspace with documents that only bring collections', async () => {
        await desk.add(
            { 'one.json': documentText('One'), 'two.json': documentText('Two') },
            { scope: 'workspace' },
        );

        await expect(desk.start()).resolves.toMatchObject([{ state: 'done' }, { state: 'done' }]);

        const [id = ''] = (await workspaces()).filter((each) => each !== 'shop');

        await expect(collections(id)).resolves.toEqual(['One', 'Two']);
        await committed();
    });

    it('leaves no workspace when nothing lands in it', async () => {
        await desk.add({ 'bad.json': documentText('Bad', [5]) }, { scope: 'workspace' });

        await expect(desk.start()).resolves.toMatchObject([{ state: 'failed' }]);
        await expect(workspaces()).resolves.toEqual(['shop']);
        await expect(repo.dirty()).resolves.toBe('');
    });

    it('makes a workspace of its own for a document that is a whole one', async () => {
        desk = deskOf(repo.root(), { ...fixtureFormat, ownWorkspace: true });
        await desk.add({ 'one.json': documentText('Whole') }, SHOP_DOOR);
        const [row] = await desk.start();

        expect(row?.landed?.workspaceId).not.toBe('shop');
        await expect(collections(row?.landed?.workspaceId)).resolves.toEqual(['Whole']);
    });

    it('puts a new collection and a whole workspace together while a save has the turn', async () => {
        const saving = Promise.withResolvers<undefined>();
        const saved = inTurn(repo.root(), () => saving.promise);

        desk = deskOf(repo.root(), { ...fixtureFormat, ownWorkspace: true });
        await desk.add({ 'one.json': documentText('Whole', ['https://a.test']) }, SHOP_DOOR);

        const landing = desk.start();

        await vi.waitFor(() => {
            expect(desk.imports.tray.rows()).toMatchObject([
                { state: 'running', written: { done: 2, total: 2 } },
            ]);
        });
        saving.resolve(undefined);
        await saved;

        await expect(landing).resolves.toMatchObject([{ state: 'done' }]);
    });

    it('does not bring back a workspace or an origin that is gone', async () => {
        await desk.add({ 'one.json': documentText('Orders') });
        await rm(join(repo.root(), 'workspaces', 'shop'), { recursive: true, maxRetries: 10 });

        await expect(desk.start()).resolves.toMatchObject([
            { state: 'failed', problem: { code: 'workspace-gone' } },
        ]);
        await expect(workspaces()).resolves.toEqual([]);

        desk = deskOf(join(repo.root(), '..', 'removed'));
        await desk.add({ 'one.json': documentText('Orders') }, { scope: 'workspace' });

        await expect(desk.start()).resolves.toMatchObject([
            { state: 'failed', problem: { code: 'workspace-gone' } },
        ]);
        await expect(readdir(join(repo.root(), '..', 'removed'))).rejects.toThrow('ENOENT');
    });
});
