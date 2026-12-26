import { readdir } from 'node:fs/promises';
import { join } from 'node:path';

import { degradation } from '@mandor/interop-core';
import { deleteWorkspace, readGlobals, standingCollections } from '@mandor/store-fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { fixtureFormat } from '../interop/fixture-format.js';
import { tempRepo } from '../repo/support/temp-repo.js';
import {
    deskOf,
    documentText,
    environment,
    globalsText,
    seedShop,
    type Desk,
} from './support/landing.js';

vi.mock('electron', async () => ({
    safeStorage: (await import('../support/safe-storage-double.js')).safeStorageDouble(),
}));

const NEW = { scope: 'workspace' } as const;

const repo = tempRepo();

let desk: Desk;

beforeEach(async () => {
    await seedShop(repo.root());
    desk = deskOf(repo.root());
});

/** The workspaces an import made. */
async function made(): Promise<string[]> {
    const ids = await readdir(join(repo.root(), 'workspaces'));

    return ids.filter((id) => id !== 'shop');
}

async function namesIn(workspaceId: string): Promise<string[]> {
    const standing = await standingCollections(repo.root(), workspaceId);

    return standing.map(({ name }) => name).sort();
}

/** Starts five and stops at once: three are being written, and two go back to the list. */
async function stoppedHalfway(): Promise<string> {
    const names = ['A', 'B', 'C', 'D', 'E'];

    await desk.add(
        Object.fromEntries(names.map((name) => [`${name}.json`, documentText(name)])),
        NEW,
    );

    const writing = desk.start();

    desk.imports.queue.stop();

    const rows = await writing;

    expect(rows.map(({ state }) => state)).toEqual(['done', 'done', 'done', 'ready', 'ready']);

    const [id = ''] = await made();

    return id;
}

describe('going on with an import that was stopped', () => {
    it('puts the rest in the workspace the first ones made', async () => {
        const id = await stoppedHalfway();

        await desk.start();

        await expect(made()).resolves.toEqual([id]);
        await expect(namesIn(id)).resolves.toEqual(['A', 'B', 'C', 'D', 'E']);
    });

    it('makes that workspace again when it was deleted meanwhile', async () => {
        const id = await stoppedHalfway();

        await deleteWorkspace(repo.root(), id);

        const rows = await desk.start();

        expect(rows.map(({ state }) => state)).toEqual(Array.from({ length: 5 }, () => 'done'));
        await expect(namesIn(id)).resolves.toEqual(['D', 'E']);
    });
});

describe('a document that is already on its way in', () => {
    it('is updated by the batch behind it, and not added twice', async () => {
        const text = documentText('Orders');
        const rows = await desk.add({ 'one.json': text, 'two.json': text });

        for (const { id } of rows) {
            desk.imports.queue.start([{ id, way: 'update' }]);
        }

        await expect(desk.settled()).resolves.toMatchObject([{ state: 'done' }, { state: 'done' }]);
        await expect(namesIn('shop')).resolves.toEqual(['Orders']);
    });
});

describe('a document that brings no collection to the workspace of its door', () => {
    it('makes no workspace for variables that are of the origin', async () => {
        await desk.add({ 'globals.json': globalsText('region') }, NEW);

        await expect(desk.start()).resolves.toMatchObject([{ state: 'done', landed: null }]);
        await expect(made()).resolves.toEqual([]);
        await expect(readGlobals(repo.root())).resolves.toMatchObject({
            variables: [{ name: 'region' }],
        });
    });

    it('is never already there when it is a whole workspace, and says all it loses', async () => {
        const lost = degradation('documentWarning', { text: 'x' });
        const brought = { ...environment('Orders', 'prod'), degradations: [lost] };

        await desk.add({ 'one.json': documentText('Orders') });
        await desk.start();
        desk = deskOf(repo.root(), { ...fixtureFormat, ownWorkspace: true });

        await expect(
            desk.add({ 'two.json': documentText('Orders', ['https://a.test'], [brought]) }),
        ).resolves.toMatchObject([{ state: 'ready', here: false, notes: [lost] }]);
        await expect(desk.start()).resolves.toMatchObject([{ state: 'done', here: false }]);
    });
});
