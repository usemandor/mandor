import type * as StoreFs from '@mandor/store-fs';
import { buildImportPlan, readItem, standingCollections, writeItem } from '@mandor/store-fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { tempRepo } from '../repo/support/temp-repo.js';
import { deskOf, documentText, seedShop, type Desk } from './support/landing.js';

vi.mock('@mandor/store-fs', { spy: true });
vi.mock('electron', async () => ({
    safeStorage: (await import('../support/safe-storage-double.js')).safeStorageDouble(),
}));

const repo = tempRepo();

let desk: Desk;

beforeEach(async () => {
    await seedShop(repo.root());
    desk = deskOf(repo.root());
});

/** A document brought in once, whose request a person then points somewhere else. */
async function importedAndEdited(): Promise<void> {
    await desk.add({ 'one.json': documentText('Orders', ['https://a.test']) });
    await desk.start();

    const [{ route } = { route: '' }] = await standingCollections(repo.root(), 'shop');
    const item = `${route}/request-0`;
    const mine = await readItem(repo.root(), 'shop', item);
    const body = { ...mine.body, url: 'https://mine.test' };

    await writeItem(repo.root(), 'shop', item, { ...mine, body });
}

/** Holds the next reading of the whole workspace until it is let go. */
async function heldReading(): Promise<() => void> {
    const actual = await vi.importActual<typeof StoreFs>('@mandor/store-fs');
    const gate = Promise.withResolvers<undefined>();

    vi.mocked(buildImportPlan).mockImplementationOnce(async (...ask) => {
        await gate.promise;

        return actual.buildImportPlan(...ask);
    });

    return () => {
        gate.resolve(undefined);
    };
}

describe('what an update would keep of a document already there', () => {
    it('is said once it is read, and the row is ready before that', async () => {
        await importedAndEdited();

        const release = await heldReading();
        const rows = await desk.add({ 'two.json': documentText('Orders', ['https://b.test']) });

        expect(rows.at(-1)).toMatchObject({ state: 'ready', here: true, notes: [] });

        release();

        await vi.waitFor(() => {
            expect(desk.imports.tray.rows().at(-1)?.notes).toEqual([
                {
                    code: 'keptAsYours',
                    values: {},
                    kept: [{ name: 'request-0', parts: [{ part: 'url' }] }],
                },
            ]);
        });
    });
});
