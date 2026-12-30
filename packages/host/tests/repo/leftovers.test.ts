import { execFile } from 'node:child_process';
import { mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';

import { claimBatch, inTurn, saveOwedWrites } from '@mandor/store-fs';
import { describe, expect, it, vi } from 'vitest';

import { flushCommits } from '../../src/repo/commit-scheduler.js';
import { commitLeftovers, commitOwed, sweepLeftovers } from '../../src/repo/leftovers.js';
import { reshapeRepo } from '../../src/repo/reshape-repo.js';
import { writeInRepo } from '../../src/repo/write-in-repo.js';
import { runtimeOrigin, tempRepo } from './support/temp-repo.js';

vi.mock('electron', async () => ({
    safeStorage: (await import('../support/safe-storage-double.js')).safeStorageDouble(),
}));

const repo = tempRepo();

const FILE = 'workspaces/pagos/workspace.yaml';

/** What main does as it opens: looks at the tree, then commits what it owes. */
async function open(): Promise<void> {
    const { userDataDir, id } = runtimeOrigin(repo);

    await sweepLeftovers(repo.root(), { userDataDir, repo: id });
}

async function seed(path: string, text: string): Promise<void> {
    await mkdir(join(repo.root(), path, '..'), { recursive: true });
    await repo.write(path, text);
}

/** Requests of one collection, each in its file. */
async function seedMany(count: number): Promise<void> {
    for (let at = 0; at < count; at += 1) {
        await seed(`workspaces/pagos/collections/cobros/${String(at)}.yaml`, 'name: Uno\n');
    }
}

describe('what the tree held when the origin opened', () => {
    /** A crash inside the calm before a commit leaves the edit on disk and in no commit. */
    it('commits an edit no commit holds and removes the temporary a cut write left', async () => {
        const temporary = `${FILE}.0f8e2a6c-1b2d-4c3e-9f4a-5b6c7d8e9f0a.tmp`;

        await seed(FILE, 'name: Pagos\n');
        await repo.write(temporary, 'name: Pa');

        await open();
        await commitLeftovers(repo.root(), () => false);

        expect(await repo.subjects()).toEqual([`update ${FILE}`, 'init repo']);
        expect(await repo.dirty()).toBe('');
    });

    it('leaves what a batch still writes to be saved once it ends', async () => {
        const release = await claimBatch(repo.root(), 'one');

        await seed(FILE, 'name: Pagos\n');
        await saveOwedWrites(repo.root(), [
            { message: 'add', files: [{ path: FILE, mark: null }], batch: 'one' },
        ]);
        await open();
        await commitLeftovers(repo.root(), () => false);

        expect(await repo.subjects()).toEqual(['init repo']);

        await release();
        await flushCommits(repo.root());

        expect(await repo.subjects()).toEqual([`update ${FILE}`, 'init repo']);
    });

    it('commits nothing when the tree is clean', async () => {
        await open();
        await commitLeftovers(repo.root(), () => false);

        expect(await repo.subjects()).toEqual(['init repo']);
    });

    it('gathers what it found in one commit that says how many files it holds', async () => {
        await seed('a.txt', 'a\n');
        await seed('b.txt', 'b\n');

        await open();
        await commitLeftovers(repo.root(), () => false);

        expect(await repo.subjects()).toEqual(['update 2 files', 'init repo']);
        expect((await repo.lastFiles()).sort()).toEqual(['a.txt', 'b.txt']);
        expect(await repo.dirty()).toBe('');
    });

    it('lands only the file a save is about before it, and leaves the others gathered', async () => {
        await seed(FILE, 'name: Pagos\n');
        await seed('a.txt', 'a\n');
        await seed('b.txt', 'b\n');
        await open();

        await writeInRepo(
            { root: repo.root(), path: FILE, change: { kind: 'rename-workspace', name: 'cobros' } },
            () => repo.write(FILE, 'name: Cobros\n'),
        );

        expect(await repo.subjects()).toEqual([`update ${FILE}`, 'init repo']);

        await commitLeftovers(repo.root(), () => false);
        await flushCommits(repo.root());

        expect((await repo.subjects()).slice(0, 2).sort()).toEqual([
            'rename workspace cobros',
            'update 2 files',
        ]);
        expect(await repo.dirty()).toBe('');
    });

    /** A repo of its own with no commit is something git does not take, whatever we ask. */
    it('leaves out what git will not take and commits the rest', async () => {
        await seed('a.txt', 'a\n');
        await seed('b.txt', 'b\n');
        await promisify(execFile)('git', ['init', '-q', join(repo.root(), 'nested')]);
        await open();

        await commitLeftovers(repo.root(), () => false);

        expect(await repo.subjects()).toEqual(['update 2 files', 'init repo']);
        expect(await repo.dirty()).toBe('?? nested/');
    });

    it('holds in one commit what was written by the dozen while nobody watched', async () => {
        await seedMany(30);

        await open();
        await commitLeftovers(repo.root(), () => false);

        expect(await repo.subjects()).toEqual(['update 30 files', 'init repo']);
        expect(await repo.dirty()).toBe('');
    });

    it('lands it all in one commit before a change of structure takes its place away', async () => {
        await seedMany(30);
        await open();

        await reshapeRepo(
            { root: repo.root(), paths: ['workspaces'], change: { kind: 'empty-repo' } },
            () => rm(join(repo.root(), 'workspaces'), { recursive: true, maxRetries: 10 }),
        );

        expect(await repo.subjects()).toEqual(['empty repo', 'update 30 files', 'init repo']);
        expect(await repo.dirty()).toBe('');
    });

    it('stops where it is told to and leaves the rest on disk', async () => {
        let asked = 0;

        await seed('a.txt', 'a\n');
        await open();
        await seed('b.txt', 'b\n');
        await open();

        await commitLeftovers(repo.root(), () => asked++ > 0);

        expect(await repo.subjects()).toHaveLength(2);
        expect(await repo.dirty()).not.toBe('');
    });

    /** The history reads in the order things happened: what was there, then what the user did. */
    it('lands under its own message before a save of the app over it', async () => {
        await seed(FILE, 'name: Pagos\n');
        await open();

        await writeInRepo(
            { root: repo.root(), path: FILE, change: { kind: 'rename-workspace', name: 'cobros' } },
            () => repo.write(FILE, 'name: Cobros\n'),
        );
        await flushCommits(repo.root());

        expect(await repo.subjects()).toEqual([
            'rename workspace cobros',
            `update ${FILE}`,
            'init repo',
        ]);
    });

    it('lands before a change of structure takes its place away', async () => {
        await seed(FILE, 'name: Pagos\n');
        await seed('notes.txt', 'left alone\n');
        await open();

        await reshapeRepo(
            {
                root: repo.root(),
                paths: ['workspaces'],
                change: { kind: 'empty-repo' },
            },
            () => rm(join(repo.root(), 'workspaces'), { recursive: true, maxRetries: 10 }),
        );

        expect(await repo.subjects()).toEqual(['empty repo', `update ${FILE}`, 'init repo']);
        // Nothing of the change touched it: it still waits for its own turn.
        expect(await repo.dirty()).toContain('notes.txt');
    });

    /** A change that names its places once done may still rewrite the documents of the repo. */
    it('lands what the repo documents held before a change that names its places later', async () => {
        await seed('mandor.yaml', 'name: Mandor\n');
        await open();

        await reshapeRepo(
            {
                root: repo.root(),
                paths: () => ['mandor.yaml'],
                change: { kind: 'create-workspace', name: 'cobros' },
            },
            () => repo.write('mandor.yaml', 'name: Cobros\n'),
        );

        expect(await repo.subjects()).toEqual([
            'create workspace cobros',
            'update mandor.yaml',
            'init repo',
        ]);
    });

    it('covers only what is at or under the places asked for', async () => {
        await seed('notes.txt', 'one\n');
        await seed('notes-2.txt', 'two\n');
        await open();

        await inTurn(repo.root(), () => commitOwed(repo.root(), ['notes']));

        expect(await repo.subjects()).toEqual(['init repo']);
    });
});
