// A level is edited by a person in one part and by its document in another: the responses know by
// themselves whether someone edited them, apart from the rest of the settings.
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { fingerprintOf, type ImportResource } from '@mandor/interop-core';
import type { ResponseExample } from '@mandor/schema';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
    createWorkspace,
    readFolderSettings,
    standingCollections,
    writeFolderSettings,
    writeRepoTree,
} from '../../src/index.js';
import { heldParts } from '../../src/import/carried-settings.js';
import { bring, collection, everyTicked, item, of } from './shop-import.js';

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-level-'));

    await writeRepoTree(root, 'Demo');
    await createWorkspace(root, { id: 'shop', name: 'Shop', kind: 'sync' });
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

const MINE = { type: 'bearer', token: '{{mine}}' } as const;

function answer(name: string): ResponseExample {
    return { name, status: '401', contentType: '', body: '' };
}

type Settings = Record<string, unknown>;

function usersFolder(fields: Settings): ImportResource {
    const all = { ...fields };

    return of(
        { place: 'folder', route: 'api/users', name: 'users', fields: all },
        fingerprintOf(all),
    );
}

/** The document, with these settings on its collection or on its one folder. */
const AT = {
    collection: {
        path: '',
        document: (fields: Settings) => [collection(fields), item('api/list', 'http://a.test/l')],
    },
    folder: {
        path: '/users',
        document: (fields: Settings) => [
            collection(),
            usersFolder(fields),
            item('api/users/list', 'http://a.test/l'),
        ],
    },
};

describe.each(Object.entries(AT))('a %s a person edited in one part', (_level, at) => {
    async function route(): Promise<string> {
        const [standing] = await standingCollections(root, 'shop');

        return `${standing?.route ?? ''}${at.path}`;
    }

    async function held() {
        const settings = await readFolderSettings(root, 'shop', await route());
        const { auth, description, responses = [] } = settings;

        return { auth, description, responses: responses.map(({ name }) => name) };
    }

    async function edit(patch: Parameters<typeof writeFolderSettings>[3]): Promise<void> {
        await writeFolderSettings(root, 'shop', await route(), patch);
    }

    function brought(description: string, name: string) {
        return at.document({ description, responses: [answer(name)] });
    }

    beforeEach(async () => {
        await bring(root, brought('One', 'NoSession'), 'update');
    });

    it('keeps the auth they put and follows the document in its responses', async () => {
        await edit({ auth: MINE });

        for (let round = 0; round < 2; round += 1) {
            await bring(root, brought('One', 'Expired'), 'update');

            expect(await held()).toEqual({
                auth: MINE,
                description: 'One',
                responses: ['Expired'],
            });
        }
    });

    it('keeps the response they wrote and follows the document in the rest', async () => {
        await edit({ responses: [answer('Mine')] });

        for (let round = 0; round < 2; round += 1) {
            await bring(root, brought('Two', 'NoSession'), 'update');

            expect(await held()).toEqual({
                auth: undefined,
                description: 'Two',
                responses: ['Mine'],
            });
        }
    });

    it('takes the next response of the document after they keep editing the settings', async () => {
        await edit({ auth: MINE });
        await bring(root, brought('One', 'Expired'), 'update');
        await bring(root, brought('One', 'Gone'), 'update');

        expect((await held()).responses).toEqual(['Gone']);
    });
});

describe('a level a person edited where the document changes it', () => {
    it('stays as they left it, the entry accepted or not', async () => {
        await bring(root, AT.collection.document({ description: 'One' }), 'update');

        const [standing] = await standingCollections(root, 'shop');
        const path = standing?.route ?? '';

        await writeFolderSettings(root, 'shop', path, { description: 'Mine' });

        for (const settle of [undefined, everyTicked]) {
            await bring(root, AT.collection.document({ description: 'Two' }), 'update', settle);

            const { description } = await readFolderSettings(root, 'shop', path);

            expect(description).toBe('Mine');
        }
    });
});

describe('the parts a level holds something of', () => {
    it('are none for a bare one, and each by what it declares', () => {
        const bare = { description: undefined };

        expect(heldParts(bare)).toEqual([]);
        expect(heldParts({ ...bare, description: 'd' })).toEqual(['settings']);
        expect(heldParts({ ...bare, responses: [answer('A')] })).toEqual(['responses']);
    });
});
