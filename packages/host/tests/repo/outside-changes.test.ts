import { mkdir, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';

import { commitAll } from '@mandor/git';
import type { ChangedEntity } from '@mandor/schema';
import { claimBatch, saveOwedWrites, writeConflict, type DiskChange } from '@mandor/store-fs';
import { beforeEach, describe, expect, it } from 'vitest';

import { flushCommits } from '../../src/repo/commit-scheduler.js';
import { onConflictsChanged } from '../../src/repo/conflict-events.js';
import { rememberText } from '../../src/repo/known-texts.js';
import { followOutsideChanges } from '../../src/repo/outside-changes.js';
import { reshapeRepo } from '../../src/repo/reshape-repo.js';
import { writeInRepo } from '../../src/repo/write-in-repo.js';
import { landFiles } from './support/land-files.js';
import { runtimeOrigin, tempRepo } from './support/temp-repo.js';

const repo = tempRepo();

/** Where a secret written into a file by hand would be kept: no test here writes one. */
function home(): { userDataDir: string; repo: string } {
    const { userDataDir, id } = runtimeOrigin(repo);

    return { userDataDir, repo: id };
}

const FILE = 'workspaces/pagos/workspace.yaml';
const ENTITY: ChangedEntity = { area: 'workspace', workspaceId: 'pagos' };

async function follow(changes: DiskChange[]): Promise<ChangedEntity[][]> {
    const pushes: ChangedEntity[][] = [];

    await followOutsideChanges(repo.root(), changes, (entities) => pushes.push(entities), home());

    return pushes;
}

async function seed(text: string): Promise<void> {
    await mkdir(join(repo.root(), 'workspaces', 'pagos'), { recursive: true });
    await repo.write(FILE, text);
}

describe('following what changed on disk without the app', () => {
    it('commits a file written by hand and tells the window which entity it is', async () => {
        await seed('name: Pagos\n');
        rememberText(repo.root(), FILE, 'name: Otro\n');

        const pushes = await follow([{ kind: 'changed', path: FILE }]);

        await flushCommits(repo.root());

        expect(pushes).toEqual([[ENTITY]]);
        expect(await repo.subjects()).toEqual([`update ${FILE}`, 'init repo']);
    });

    it('calls a file nobody read, and that exists, a change from outside', async () => {
        await seed('name: Pagos\n');

        expect(await follow([{ kind: 'changed', path: FILE }])).toEqual([[ENTITY]]);
    });

    it('stays quiet about a file that says what the window was told', async () => {
        await seed('name: Pagos\n');
        rememberText(repo.root(), FILE, 'name: Pagos\n');

        expect(await follow([{ kind: 'changed', path: FILE }])).toEqual([]);
        expect(await repo.subjects()).toEqual(['init repo']);
    });

    it('stays quiet about a file that is not there and nobody read', async () => {
        expect(await follow([{ kind: 'removed', path: FILE }])).toEqual([]);
    });

    it('stays quiet about what an import brought, and tells what happens to it later', async () => {
        await landFiles(repo.root(), 'workspaces/pagos', { 'workspace.yaml': 'name: Pagos\n' });

        expect(await follow([{ kind: 'changed', path: FILE }])).toEqual([]);

        await rm(join(repo.root(), FILE));

        expect(await follow([{ kind: 'removed', path: FILE }])).toEqual([[ENTITY]]);
    });

    it('stays quiet about the temporary of a write, which is no file of anyone', async () => {
        const temporary = 'workspaces/pagos/.0f8e2a6c-1b2d-4c3e-9f4a-5b6c7d8e9f0a.tmp';

        await seed('name: Pagos\n');
        await repo.write(temporary, 'name: Pa');

        expect(await follow([{ kind: 'changed', path: temporary }])).toEqual([]);
        await flushCommits(repo.root());
        expect(await repo.subjects()).toEqual(['init repo']);
    });

    it('tells the window about a file removed that it believed was there', async () => {
        rememberText(repo.root(), FILE, 'name: Pagos\n');

        expect(await follow([{ kind: 'removed', path: FILE }])).toEqual([[ENTITY]]);
    });

    it('judges both ends of a move and tells each entity once', async () => {
        const to = 'workspaces/pagos/environments/prod.yaml';

        await seed('name: Pagos\n');
        rememberText(repo.root(), FILE, 'name: Otro\n');
        await mkdir(join(repo.root(), 'workspaces', 'pagos', 'environments'));
        await repo.write(to, 'name: Prod\n');

        const pushes = await follow([
            { kind: 'moved', from: FILE, to },
            { kind: 'changed', path: FILE },
        ]);

        expect(pushes).toEqual([
            [ENTITY, { area: 'environment', workspaceId: 'pagos', id: 'prod' }],
        ]);
    });

    it('commits but does not tell the window about a path outside the shape of a repo', async () => {
        await repo.write('notes.txt', 'hola\n');

        const pushes = await follow([{ kind: 'changed', path: 'notes.txt' }]);

        await flushCommits(repo.root());

        expect(pushes).toEqual([]);
        expect(await repo.subjects()).toEqual(['update notes.txt', 'init repo']);
    });

    it('commits what one batch brings in one commit', async () => {
        await repo.write('a.txt', 'a\n');
        await repo.write('b.txt', 'b\n');

        await follow([
            { kind: 'changed', path: 'a.txt' },
            { kind: 'changed', path: 'b.txt' },
        ]);
        await flushCommits(repo.root());

        expect(await repo.subjects()).toEqual(['update 2 files', 'init repo']);
        expect(await repo.dirty()).toBe('');
    });

    it('joins to the commit still waiting what the next batch brings', async () => {
        await repo.write('a.txt', 'a\n');
        await follow([{ kind: 'changed', path: 'a.txt' }]);
        await repo.write('b.txt', 'b\n');
        await repo.write('a.txt', 'again\n');
        await follow([
            { kind: 'changed', path: 'a.txt' },
            { kind: 'changed', path: 'b.txt' },
        ]);

        await flushCommits(repo.root());

        expect(await repo.subjects()).toEqual(['update 2 files', 'init repo']);
    });

    it('leaves a folder alone: its files report themselves', async () => {
        await mkdir(join(repo.root(), 'workspaces', 'pagos'), { recursive: true });

        expect(await follow([{ kind: 'changed', path: 'workspaces/pagos' }])).toEqual([]);
    });

    it('keeps the name of an edit of the app that is still waiting for its calm', async () => {
        await mkdir(join(repo.root(), 'workspaces', 'pagos'), { recursive: true });
        await writeInRepo(
            {
                root: repo.root(),
                path: FILE,
                change: { kind: 'rename-workspace', name: 'pagos' },
            },
            () => seed('name: Pagos\n'),
        );

        await follow([{ kind: 'changed', path: FILE }]);
        await flushCommits(repo.root());

        expect(await repo.subjects()).toEqual(['rename workspace pagos', 'init repo']);
    });

    it('tells the clashes changed when what changed is a file a clash waits on', async () => {
        const changed: string[] = [];
        const stop = onConflictsChanged((where) => changed.push(where));

        await seed('name: Pagos\n');
        await writeConflict(repo.root(), {
            path: FILE,
            source: 'merge',
            base: 'name: Antes\n',
            theirs: 'name: Suyo\n',
            at: '2026-10-01T10:00:00.000Z',
        });
        await follow([{ kind: 'changed', path: FILE }]);
        stop();

        expect(changed).toEqual([repo.root()]);
    });
});

describe('following what was deleted without the app, of files nobody opened', () => {
    const FOLDER = 'workspaces/pagos/collections/pedidos';
    const ITEM = `${FOLDER}/alta.yaml`;
    const GROUP = `${FOLDER}/collection.yaml`;

    function at(path: string): ChangedEntity {
        return { area: 'collections', workspaceId: 'pagos', path };
    }

    /** A collection the history holds and nobody has read: what an origin is opened with. */
    beforeEach(async () => {
        await mkdir(join(repo.root(), FOLDER), { recursive: true });
        await repo.write(GROUP, 'name: Pedidos\n');
        await repo.write(ITEM, 'kind: request\nname: Alta\n');
        await commitAll(repo.root(), 'collections');
    });

    async function newest(): Promise<string[]> {
        await flushCommits(repo.root());

        return (await repo.lastFiles()).sort();
    }

    it('tells the window about a deleted file and takes it to the history, once', async () => {
        await rm(join(repo.root(), ITEM));

        expect(await follow([{ kind: 'removed', path: ITEM }])).toEqual([[at('pedidos/alta')]]);
        expect(await follow([{ kind: 'removed', path: ITEM }])).toEqual([]);
        expect(await newest()).toEqual([ITEM]);
    });

    /** Some systems name only the folder that went. */
    it('takes a deleted folder as every file that was in it', async () => {
        await rm(join(repo.root(), FOLDER), { recursive: true, maxRetries: 10 });

        expect(await follow([{ kind: 'removed', path: FOLDER }])).toEqual([
            [at('pedidos/alta'), at('pedidos')],
        ]);
        expect(await newest()).toEqual([ITEM, GROUP]);
        expect(await repo.dirty()).toBe('');
    });

    it('takes a renamed folder as what left and what arrived, in one commit', async () => {
        const to = 'workspaces/pagos/collections/cobros';

        await rename(join(repo.root(), FOLDER), join(repo.root(), to));

        const pushes = await follow([{ kind: 'moved', from: FOLDER, to }]);

        expect(pushes).toEqual([
            [at('pedidos/alta'), at('pedidos'), at('cobros/alta'), at('cobros')],
        ]);
        await flushCommits(repo.root());
        expect(await repo.dirty()).toBe('');
    });

    /** Windows and macOS name only the folder when one is moved in from out of their sight. */
    it('takes a folder that arrived whole as every file in it', async () => {
        const to = 'workspaces/pagos/collections/cobros';

        await mkdir(join(repo.root(), to));
        await repo.write(`${to}/collection.yaml`, 'name: Cobros\n');

        expect(await follow([{ kind: 'arrived', path: to }])).toEqual([[at('cobros')]]);
        await flushCommits(repo.root());
        expect(await repo.dirty()).toBe('');
        expect(await follow([{ kind: 'arrived', path: to }])).toEqual([]);
    });

    it('tells the end of a file it told the window about, committed or not', async () => {
        const made = `${FOLDER}/baja.yaml`;

        await repo.write(made, 'kind: request\nname: Baja\n');
        await follow([{ kind: 'changed', path: made }]);
        await rm(join(repo.root(), made));

        expect(await follow([{ kind: 'removed', path: made }])).toEqual([[at('pedidos/baja')]]);
    });

    it('stays quiet about a file made and deleted that nobody ever had', async () => {
        const passing = `${FOLDER}/paso.yaml`;

        expect(await follow([{ kind: 'removed', path: passing }])).toEqual([]);
        await flushCommits(repo.root());
        expect(await repo.subjects()).toEqual(['collections', 'init repo']);
    });

    it('stays quiet about what the app itself removed', async () => {
        await reshapeRepo(
            { root: repo.root(), paths: [FOLDER], change: { kind: 'delete-item', name: 'x' } },
            () => rm(join(repo.root(), FOLDER), { recursive: true, maxRetries: 10 }),
        );

        expect(
            await follow([
                { kind: 'removed', path: ITEM },
                { kind: 'removed', path: FOLDER },
            ]),
        ).toEqual([]);
    });
});

describe('what a batch of the command line is still writing', () => {
    const OTHER = 'workspaces/pagos/notes.txt';

    /** A batch that wrote `FILE`, as it notes what it owes. */
    async function batchWrote(): Promise<() => Promise<void>> {
        const release = await claimBatch(repo.root(), 'one');

        await seed('name: Pagos\n');
        await saveOwedWrites(repo.root(), [
            { message: 'add', files: [{ path: FILE, mark: null }], batch: 'one' },
        ]);

        return release;
    }

    it('waits for the batch to end, and lets the rest be saved', async () => {
        const release = await batchWrote();

        await repo.write(OTHER, 'by hand\n');
        await follow([
            { kind: 'changed', path: FILE },
            { kind: 'changed', path: OTHER },
        ]);
        await flushCommits(repo.root());

        expect(await repo.subjects()).toEqual([`update ${OTHER}`, 'init repo']);

        await flushCommits(repo.root());

        expect(await repo.subjects()).toHaveLength(2);

        await release();
        await flushCommits(repo.root());

        expect(await repo.subjects()).toEqual([`update ${FILE}`, `update ${OTHER}`, 'init repo']);
    });
});
