import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
    createCollectionItem,
    createWorkspace,
    readCollectionTree,
    readItem,
    renameItem,
    standingCollections,
    writeItem,
    writeRepoTree,
} from '../../src/index.js';
import { bring, collection, folder, item } from './shop-import.js';

let root: string;
/** The id the first import drew for its collection. */
let api: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-ways-'));

    await writeRepoTree(root, 'Demo');
    await createWorkspace(root, { id: 'shop', name: 'Shop', kind: 'sync' });
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

const FIRST = [
    collection(),
    item('api/a', 'https://one/a'),
    item('api/b', 'https://one/b'),
    item('api/c', 'https://one/c'),
    folder('api/old'),
    item('api/old/x', 'https://one/x'),
];

const SECOND = [
    collection(),
    item('api/a', 'https://two/a'),
    item('api/b', 'https://one/b'),
    item('api/d', 'https://two/d'),
];

async function urlOf(route: string): Promise<unknown> {
    return (await readItem(root, 'shop', route)).body['url'];
}

type Nodes = Awaited<ReturnType<typeof readCollectionTree>>['nodes'];

/** Every node of the workspace, its collection told by name, with the name a person reads. */
async function held(): Promise<Record<string, string>> {
    const found: Record<string, string> = {};
    const walk = (nodes: Nodes, prefix: string): void => {
        for (const node of nodes) {
            const own = node.path.slice(node.path.lastIndexOf('/') + 1);
            const path = prefix === '' ? node.name : `${prefix}/${own}`;

            found[path] = node.name;
            walk('children' in node ? node.children : [], path);
        }
    };

    walk((await readCollectionTree(root, 'shop')).nodes, '');

    return found;
}

async function firstImport(): Promise<void> {
    await bring(root, FIRST, 'update');

    const [standing] = await standingCollections(root, 'shop');

    api = standing?.route ?? '';
}

/** The person edits one, renames one, and makes two of their own, one of them in a folder. */
async function workOnIt(): Promise<void> {
    const edited = await readItem(root, 'shop', `${api}/a`);

    await writeItem(root, 'shop', `${api}/a`, {
        ...edited,
        body: { ...edited.body, url: 'https://mine/a' },
    });
    await renameItem(root, 'shop', `${api}/b`, 'My b');
    await createCollectionItem(root, 'shop', api, { id: 'd', kind: 'request', name: 'Mine' });
    await createCollectionItem(root, 'shop', `${api}/old`, {
        id: 'own',
        kind: 'request',
        name: 'Own',
    });
}

describe('bringing the same document again, after a person worked on it', () => {
    beforeEach(async () => {
        await firstImport();
        await workOnIt();
    });

    it('updates around the work of the person, and adds what is new beside theirs', async () => {
        await bring(root, SECOND, 'update');

        expect(await held()).toEqual({
            API: 'API',
            'API/a': 'a',
            'API/b': 'My b',
            'API/c': 'c',
            'API/d': 'Mine',
            'API/d-2': 'd',
            'API/old': 'Old',
            'API/old/x': 'x',
            'API/old/own': 'Own',
        });
        expect(await urlOf(`${api}/a`)).toBe('https://mine/a');
        expect(await urlOf(`${api}/d-2`)).toBe('https://two/d');
    });

    it('replaces the edits and drops what is gone, never what the person made', async () => {
        await bring(root, SECOND, 'replace');

        expect(await held()).toEqual({
            API: 'API',
            'API/a': 'a',
            'API/b': 'b',
            'API/d': 'Mine',
            'API/d-2': 'd',
            'API/old': 'Old',
            'API/old/own': 'Own',
        });
        expect(await urlOf(`${api}/a`)).toBe('https://two/a');
    });

    it('brings a copy beside it and touches nothing of the first', async () => {
        const before = await held();

        await bring(root, SECOND, 'copy');

        const after = await held();

        expect(after).toMatchObject(before);
        expect(after).toMatchObject({
            'API (copy)': 'API (copy)',
            'API (copy)/a': 'a',
            'API (copy)/d': 'd',
        });
        expect(await urlOf(`${api}/a`)).toBe('https://mine/a');
    });

    it('writes the same plan twice without a second of anything', async () => {
        await bring(root, SECOND, 'update');

        const once = await held();

        await bring(root, SECOND, 'update');

        expect(await held()).toEqual(once);
    });
});
