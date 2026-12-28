import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import {
    deleteDocFolder,
    moveDocNode,
    orderDocLevel,
    readDocTree,
    renameDocFolder,
    everyTurnOver,
} from '@mandor/store-fs';
import { docsOfTree } from '@mandor/schema';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { forgetTexts } from '../../src/repo/known-texts.js';
import { WORKSPACE } from './merge-fixtures.js';
import { merged, question, type Side } from './merge-moves-support.js';
import { machinesOf, removeMachines, type TwoMachines } from './two-machines.js';

vi.mock('../../src/origin/origin-runtime.js', () => ({
    announceImport: vi.fn(),
    requestSync: vi.fn(),
}));

const DOCS = 'workspaces/pagos/docs';

function doc(title: string, body = 'one\ntwo\nthree\n'): string {
    return `---\ntitle: ${title}\n---\n${body}`;
}

const seeded = machinesOf({
    [WORKSPACE]: 'name: Pagos\n',
    [`${DOCS}/a.md`]: doc('Alfa'),
    [`${DOCS}/b.md`]: doc('Beta'),
    [`${DOCS}/guias/folder.yaml`]: 'name: Guías\n',
    [`${DOCS}/guias/c.md`]: doc('Cero'),
    [`${DOCS}/api/folder.yaml`]: 'name: API\n',
});

let machines: TwoMachines;

afterEach(async () => {
    await everyTurnOver();
    forgetTexts(machines.mine.root);
    vi.unstubAllEnvs();
    await removeMachines(machines);
});

async function run(mine: Side, theirs: Side): Promise<number> {
    machines = await seeded();

    return merged(machines, mine, theirs);
}

function moves(from: string, parent: string): Side {
    return (root) => moveDocNode(root, 'pagos', { from, parent });
}

function writes(path: string, text: string): Side {
    return (root) => writeFile(join(root, DOCS, path), text, 'utf8');
}

function removesFolder(path: string): Side {
    return (root) => deleteDocFolder(root, 'pagos', path);
}

/** Every doc of this machine as `folder/title`, in the order it reads. */
async function read(): Promise<string[]> {
    const tree = await readDocTree(machines.mine.root, 'pagos');

    return docsOfTree(tree).map((each) => [...each.folder, each.title].join('/'));
}

function textOf(path: string): Promise<string> {
    return readFile(join(machines.mine.root, DOCS, path), 'utf8');
}

describe('two machines that arrange the same docs', () => {
    it('take an edit to where the other one moved the doc', async () => {
        const edited = doc('Alfa', 'one\ntwo\nfour\n');

        await expect(run(moves('a.md', 'api'), writes('a.md', edited))).resolves.toBe(0);

        expect(await textOf('api/a.md')).toBe(edited);
        expect(await read()).toEqual(['API/Alfa', 'Beta', 'Guías/Cero']);
    });

    it('keep one copy of a doc both moved, where this one put it', async () => {
        await expect(run(moves('a.md', 'api'), moves('a.md', 'guias'))).resolves.toBe(0);

        expect(await read()).toEqual(['API/Alfa', 'Beta', 'Guías/Cero']);
    });

    it('move a folder and rename it, both at once', async () => {
        const renamed: Side = (root) => renameDocFolder(root, 'pagos', 'guias', 'Manual');

        await expect(run(moves('guias', 'api'), renamed)).resolves.toBe(0);

        expect(await read()).toEqual(['Alfa', 'API/Manual/Cero', 'Beta']);
    });

    it('order a level for the first time, both of them', async () => {
        const mine: Side = (root) => orderDocLevel(root, 'pagos', '', ['b.md', 'a.md']);
        const theirs: Side = (root) => orderDocLevel(root, 'pagos', '', ['guias', 'b.md']);

        await expect(run(mine, theirs)).resolves.toBe(0);

        expect((await read()).toSorted()).toEqual(['Alfa', 'Beta', 'Guías/Cero']);
    });

    /** The folder deleted here holds a doc the other machine wrote into: nothing of it is lost. */
    it('ask about a doc edited inside a folder deleted here, and keep its text', async () => {
        const edited = doc('Cero', 'changed\n');

        await expect(run(removesFolder('guias'), writes('guias/c.md', edited))).resolves.toBe(1);

        expect(await question(machines.mine.root)).toMatchObject({
            path: `${DOCS}/guias/c.md`,
            theirs: edited,
        });
    });

    it('keep the folder, and its name, of a doc added where the other one deleted it', async () => {
        await run(removesFolder('guias'), writes('guias/d.md', doc('Delta')));

        expect(await read()).toEqual(['Alfa', 'Beta', 'Guías/Delta']);
    });
});
