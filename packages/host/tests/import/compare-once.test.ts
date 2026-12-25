import { standingCollections } from '@mandor/store-fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { tempRepo } from '../repo/support/temp-repo.js';
import { deskOf, documentText, seedShop, type Desk } from './support/landing.js';

vi.mock('@mandor/store-fs', { spy: true });
vi.mock('electron', async () => ({
    safeStorage: (await import('../support/safe-storage-double.js')).safeStorageDouble(),
}));

const NAMES = ['A', 'B', 'C', 'D', 'E'];

const repo = tempRepo();

let desk: Desk;

beforeEach(async () => {
    await seedShop(repo.root());
    desk = deskOf(repo.root());
});

function files(names: readonly string[]): Record<string, string> {
    return Object.fromEntries(
        names.map((name, index) => [`${String(index)}.json`, documentText(name)]),
    );
}

/** How many times the collections of the workspace were read since the last time it was asked. */
function reads(): number {
    const { calls } = vi.mocked(standingCollections).mock;

    return calls.splice(0).length;
}

describe('the workspace that documents are compared with', () => {
    it('is read once for all of those added together, and once for all of those written', async () => {
        reads();

        await desk.add(files(NAMES));
        expect(reads()).toBe(1);

        await expect(desk.start()).resolves.toMatchObject(NAMES.map(() => ({ state: 'done' })));
        expect(reads()).toBe(1);
    });

    it('is looked at again by those that were stopped, once what was being written is in', async () => {
        await desk.add(files(['A', 'B', 'C', 'A', 'D']));

        const writing = desk.start();

        desk.imports.queue.stop();
        await writing;

        await vi.waitFor(() => {
            expect(desk.imports.tray.rows()).toMatchObject([
                { state: 'done' },
                { state: 'done' },
                { state: 'done' },
                { state: 'ready', here: true },
                { state: 'ready', here: false },
            ]);
        });
    });
});
