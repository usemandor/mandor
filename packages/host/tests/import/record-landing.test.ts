import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { recordLanding, type Landed } from '../../src/import/record-landing.js';
import { diskHolds, notedOnDisk } from '../../src/repo/known-texts.js';
import { isLanded } from '../../src/repo/landed-folders.js';
import { runtimeOrigin, tempRepo } from '../repo/support/temp-repo.js';

const HOLDER = 'workspaces/shop/collections';
const NEW = `${HOLDER}/orders`;
const OLD = `${HOLDER}/users`;
const LIST = `${HOLDER}/collections.yaml`;

const repo = tempRepo();
const told = { owe: vi.fn(), changed: vi.fn() };

beforeEach(async () => {
    vi.clearAllMocks();
    await mkdir(join(repo.root(), NEW), { recursive: true });
    await mkdir(join(repo.root(), OLD));
    await repo.write(`${NEW}/create.yaml`, 'name: Create\n');
    await repo.write(`${OLD}/list.yaml`, 'name: List\n');
    await repo.write(LIST, 'order: []\n');
});

function recorded(landed: Partial<Landed>): Promise<void> {
    const { userDataDir, ...origin } = runtimeOrigin(repo);

    return recordLanding({ ...told, userDataDir }, origin, {
        places: [],
        added: [],
        name: 'Orders',
        ...landed,
    });
}

describe('recording what a document left in the origin', () => {
    it('keeps the texts of the places that stood, and of the added ones when they landed', async () => {
        await recorded({ places: [LIST, NEW, OLD].map((each) => join(each)), added: [join(NEW)] });

        expect(diskHolds(repo.root(), LIST, 'order: []\n')).toBe(true);
        expect(diskHolds(repo.root(), `${OLD}/list.yaml`, 'name: List\n')).toBe(true);
        expect(notedOnDisk(repo.root(), `${NEW}/create.yaml`)).toBeUndefined();
        expect(isLanded(repo.root(), `${NEW}/create.yaml`)).toBe(true);
        expect(isLanded(repo.root(), `${OLD}/list.yaml`)).toBe(false);
    });

    it('owes one commit of all it left and tells the window the same paths', async () => {
        const { userDataDir, id } = runtimeOrigin(repo);

        await recorded({ places: [join(LIST), join(NEW), join('.mandor', 'cookies.json')] });

        expect(told.owe.mock.calls).toEqual([
            [
                repo.root(),
                {
                    paths: [LIST, NEW],
                    change: { kind: 'import-document', name: 'Orders' },
                    home: { userDataDir, repo: id },
                },
            ],
        ]);
        expect(told.changed.mock.calls).toEqual([[repo.root(), [LIST, NEW]]]);
    });

    it('says nothing when all it left is private', async () => {
        await recorded({ places: [join('.mandor', 'cookies.json')] });

        expect(told.owe).not.toHaveBeenCalled();
        expect(told.changed).not.toHaveBeenCalled();
    });
});
