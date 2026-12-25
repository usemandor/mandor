import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { commitAll, fastForward, fetchRemote, pushBranch } from '@mandor/git';
import { createCollectionItem, listConflicts, removeCollectionNode } from '@mandor/store-fs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { keepMine, resolveConflict } from '../../src/conflict/resolve-conflict.js';
import { stampsOf } from '../conflict/stamps-of.js';
import { forgetTexts } from '../../src/repo/known-texts.js';
import { mergeDivergence } from '../../src/sync/merge-divergence.js';
import { depsOf, request, WORKSPACE } from './merge-fixtures.js';
import { machinesOf, pending, removeMachines, type TwoMachines } from './two-machines.js';

const announceImport = vi.hoisted(() => vi.fn());

vi.mock('../../src/origin/origin-runtime.js', () => ({ announceImport, requestSync: vi.fn() }));

const TREE = 'workspaces/pagos/collections';
const COLLECTION = `${TREE}/c1/collection.yaml`;
const OUTER = `${TREE}/c1/f2/folder.yaml`;
const INNER = `${TREE}/c1/f2/g/folder.yaml`;
const ITEM = `${TREE}/c1/f2/g/i.yaml`;

const seeded = machinesOf({
    [WORKSPACE]: 'name: Pagos\n',
    [`${TREE}/collections.yaml`]: 'order:\n  - c1\n',
    [COLLECTION]: 'name: Uno\norder:\n  - f2\n',
    [OUTER]: 'name: Dos\norder:\n  - g\n',
    [INNER]: 'name: Tres\norder:\n  - i\n',
    [ITEM]: request('POST', '/login'),
});

let machines: TwoMachines;

afterEach(async () => {
    forgetTexts(machines.mine.root);
    announceImport.mockClear();
    vi.unstubAllEnvs();
    await removeMachines(machines);
});

type Side = (root: string) => Promise<unknown>;

function removes(path: string): Side {
    return (root) => removeCollectionNode(root, 'pagos', path);
}

function writes(files: Record<string, string>): Side {
    return async (root) => {
        for (const [path, text] of Object.entries(files)) {
            await writeFile(join(root, path), text, 'utf8');
        }
    };
}

/** Both machines change their copy, the other one sends first, and this one merges. */
async function merged(mine: Side, theirs: Side): Promise<number> {
    machines = await seeded();
    await theirs(machines.theirs);
    await commitAll(machines.theirs, 'theirs');
    await pushBranch(machines.theirs, { url: machines.bare.url });
    await mine(machines.mine.root);
    await commitAll(machines.mine.root, 'mine');
    await fetchRemote(machines.mine.root, { url: machines.bare.url });

    return (await mergeDivergence(machines.mine, depsOf().deps)).records;
}

/** Every folder and file of the collections, each file with its text. */
async function treeOf(root: string): Promise<Record<string, string>> {
    const base = join(root, TREE);
    const entries = await readdir(base, { recursive: true, withFileTypes: true });
    const listed = await Promise.all(
        entries.map(async (entry) => {
            const path = join(entry.parentPath, entry.name);
            const name = path.slice(base.length + 1).replaceAll('\\', '/');

            return entry.isFile() ? [name, await readFile(path, 'utf8')] : [`${name}/`, ''];
        }),
    );

    return Object.fromEntries(listed) as Record<string, string>;
}

/** Sends what this machine holds, takes it on the other one and answers the tree both show. */
async function shared(): Promise<string[]> {
    const { mine, theirs, bare } = machines;

    expect(await pending(mine.root)).toBe('');
    await pushBranch(mine.root, { url: bare.url });
    await fetchRemote(theirs, { url: bare.url });
    await fastForward(theirs);

    const tree = await treeOf(mine.root);

    expect(await treeOf(theirs)).toEqual(tree);

    return Object.keys(tree).sort();
}

type Answer = (root: string, id: string) => Promise<void>;

const ANSWERS: Record<string, Answer> = {
    keepMine,
    mine: (root, id) =>
        stampsOf(root, id).then((seen) =>
            resolveConflict(root, id, { '': { pick: 'ours' } }, seen),
        ),
    theirs: (root, id) =>
        stampsOf(root, id).then((seen) =>
            resolveConflict(root, id, { '': { pick: 'theirs' } }, seen),
        ),
};

/** Answers the question of one file of the clash. */
async function answer(path: string, how: string): Promise<void> {
    const { conflicts } = await listConflicts(machines.mine.root);
    const kept = conflicts.find((each) => each.record.path === path);

    await ANSWERS[how]?.(machines.mine.root, kept?.id ?? '');
}

const BARE = ['c1/', 'c1/collection.yaml', 'collections.yaml'];
const GONE = ['collections.yaml'];
const WHOLE = [
    'c1/',
    'c1/collection.yaml',
    'c1/f2/',
    'c1/f2/folder.yaml',
    'c1/f2/g/',
    'c1/f2/g/folder.yaml',
    'c1/f2/g/i.yaml',
    'collections.yaml',
];
const EDITED = writes({ [ITEM]: request('PATCH', '/login') });

describe('what one side keeps under a folder the other deleted (keep-folders, folder-files)', () => {
    it.each([
        ['c1/f2', 'keepMine', BARE],
        ['c1/f2', 'mine', BARE],
        ['c1/f2', 'theirs', WHOLE],
        ['c1', 'keepMine', GONE],
        ['c1', 'theirs', WHOLE],
    ])('I deleted %s and they edited inside, answered %s', async (node, how, expected) => {
        await expect(merged(removes(node), EDITED)).resolves.toBe(1);
        await answer(ITEM, how);

        expect(await shared()).toEqual(expected);
    });

    it.each([
        ['c1/f2', 'keepMine', WHOLE],
        ['c1/f2', 'mine', WHOLE],
        ['c1/f2', 'theirs', BARE],
        ['c1', 'keepMine', WHOLE],
        ['c1', 'theirs', GONE],
    ])('they deleted %s and I edited inside, answered %s', async (node, how, expected) => {
        await expect(merged(EDITED, removes(node))).resolves.toBe(1);
        await answer(ITEM, how);

        expect(await shared()).toEqual(expected);
    });

    it('tells the window of the folders that come back with the answer', async () => {
        await merged(removes('c1/f2'), EDITED);
        await answer(ITEM, 'theirs');

        expect(announceImport).toHaveBeenCalledWith(
            machines.mine.root,
            ['c1/f2/g/i', 'c1/f2', 'c1/f2/g'].map((path) => ({
                area: 'collections',
                workspaceId: 'pagos',
                path,
            })),
        );
    });

    it('gives the folders their files back for what they added, and asks nothing', async () => {
        const added: Side = (root) =>
            createCollectionItem(root, 'pagos', 'c1/f2/g', {
                id: 'j',
                kind: 'http',
                name: 'Nuevo',
            });

        await expect(merged(removes('c1/f2'), added)).resolves.toBe(0);

        expect(await shared()).toEqual([
            'c1/',
            'c1/collection.yaml',
            'c1/f2/',
            'c1/f2/folder.yaml',
            'c1/f2/g/',
            'c1/f2/g/folder.yaml',
            'c1/f2/g/j.yaml',
            'collections.yaml',
        ]);
    });

    it.each([
        [ITEM, INNER],
        [INNER, ITEM],
    ])('leaves no folder behind when %s is given up first and %s next', async (first, then) => {
        const mine: Side = async (root) => {
            await EDITED(root);
            await writes({ [INNER]: 'name: Otra\norder:\n  - i\n' })(root);
        };

        await expect(merged(mine, removes('c1/f2'))).resolves.toBe(2);
        await answer(first, 'theirs');
        await answer(then, 'theirs');

        expect(await shared()).toEqual(BARE);
    });
});
