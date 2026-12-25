import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import type { RepoChange } from '@mandor/git';
import { inTurn } from '@mandor/store-fs';
import { describe, expect, it } from 'vitest';

import {
    cancelCommit,
    flushAllCommits,
    flushCommits,
    forgetCommits,
    hasPendingCommit,
    scheduleCommit,
} from '../../src/repo/commit-scheduler.js';
import { LONG_CALM as LONG, plainFolder, tempRepo } from './support/temp-repo.js';

const repo = tempRepo();

/** The calm of a test: short enough to wait for by condition, long enough to share a tick. */
const CALM = 10;

function schedule(key: string, paths: string[], change: RepoChange, quietMs: number): void {
    scheduleCommit({ root: repo.root(), key, paths, change }, quietMs);
}

describe('committing an edit after the calm', () => {
    it('commits two writes of one key as one commit', async () => {
        await repo.write('a.yaml', 'one\n');
        schedule('a.yaml', ['a.yaml'], { kind: 'update-item', name: 'a' }, CALM);
        await repo.write('a.yaml', 'two\n');
        schedule('a.yaml', ['a.yaml'], { kind: 'update-item', name: 'a' }, CALM);

        await expect.poll(repo.subjects).toHaveLength(2);
        await flushCommits(repo.root());

        expect(await repo.subjects()).toEqual(['update item a', 'init repo']);
    });

    it('commits two keys as two commits, each with its own message', async () => {
        await repo.write('a.yaml', 'one\n');
        await repo.write('b.yaml', 'one\n');
        schedule('a.yaml', ['a.yaml'], { kind: 'update-item', name: 'a' }, CALM);
        schedule('b.yaml', ['b.yaml'], { kind: 'update-doc', name: 'b' }, CALM);

        await expect.poll(repo.subjects).toHaveLength(3);

        expect(new Set(await repo.subjects())).toEqual(
            new Set(['update item a', 'update doc b', 'init repo']),
        );
        expect(await repo.dirty()).toBe('');
    });

    it('keeps the message of the last write of the key', async () => {
        await repo.write('a.yaml', 'one\n');
        schedule('a', ['a.yaml'], { kind: 'create-item', name: 'a' }, LONG);
        schedule('a', ['a.yaml'], { kind: 'update-item', name: 'a' }, LONG);

        await flushCommits(repo.root());

        expect(await repo.subjects()).toEqual(['update item a', 'init repo']);
    });

    it('gathers the paths of every write of the key', async () => {
        await repo.write('a.yaml', 'one\n');
        await repo.write('b.yaml', 'one\n');
        schedule('k', ['a.yaml'], { kind: 'update-item', name: 'k' }, LONG);
        schedule('k', ['b.yaml'], { kind: 'update-item', name: 'k' }, LONG);

        await flushCommits(repo.root());

        expect((await repo.lastFiles()).sort()).toEqual(['a.yaml', 'b.yaml']);
    });
});

describe('flushing what is waiting for the calm', () => {
    it('commits at once, without waiting for the calm', async () => {
        await repo.write('a.yaml', 'one\n');
        schedule('a.yaml', ['a.yaml'], { kind: 'update-item', name: 'a' }, LONG);

        expect(await repo.subjects()).toEqual(['init repo']);

        await flushCommits(repo.root());

        expect(await repo.subjects()).toEqual(['update item a', 'init repo']);
    });

    it('flushes every repo when asked to flush all', async () => {
        await repo.write('a.yaml', 'one\n');
        schedule('a.yaml', ['a.yaml'], { kind: 'update-item', name: 'a' }, LONG);

        await flushAllCommits();

        expect(await repo.dirty()).toBe('');
    });

    it('answers when nothing is waiting', async () => {
        await expect(flushCommits(repo.root())).resolves.toBeUndefined();
    });

    it('commits nothing for a key that was cancelled', async () => {
        await repo.write('a.yaml', 'one\n');
        schedule('a.yaml', ['a.yaml'], { kind: 'update-item', name: 'a' }, LONG);

        cancelCommit(repo.root(), 'a.yaml');
        await flushCommits(repo.root());

        expect(await repo.subjects()).toEqual(['init repo']);
    });

    /** Whoever forgets them holds the turn they wait for: it is taking the folder away. */
    it('commits nothing of what was waiting for the turn when the repo was forgotten', async () => {
        await repo.write('a.yaml', 'one\n');
        schedule('a.yaml', ['a.yaml'], { kind: 'update-item', name: 'a' }, LONG);

        const flushed = await inTurn(repo.root(), () => {
            const landing = flushCommits(repo.root());

            forgetCommits(repo.root());

            return Promise.resolve({ landing });
        });

        await flushed.landing;

        expect(await repo.subjects()).toEqual(['init repo']);
    });
});

describe('asking whether a key is waiting', () => {
    it('says yes while the calm lasts and no once it was committed or cancelled', async () => {
        await repo.write('a.yaml', 'one\n');
        schedule('a.yaml', ['a.yaml'], { kind: 'update-item', name: 'a' }, LONG);

        expect(hasPendingCommit(repo.root(), 'a.yaml')).toBe(true);
        expect(hasPendingCommit(repo.root(), 'b.yaml')).toBe(false);

        await flushCommits(repo.root());

        expect(hasPendingCommit(repo.root(), 'a.yaml')).toBe(false);
    });
});

/** A commit each, a folder of thousands copied in kept the repo busy for a quarter of an hour. */
describe('edits made outside, all at once', () => {
    /** Writes as many files as asked for and leaves each waiting for its calm. */
    async function writtenOutside(count: number, root = repo.root()): Promise<string[]> {
        const paths = Array.from({ length: count }, (_, at) => `${String(at)}.yaml`);

        await Promise.all(paths.map((path) => writeFile(join(root, path), 'x\n', 'utf8')));

        for (const path of paths) {
            const change = { kind: 'outside-edit', path } as const;

            scheduleCommit({ root, key: `outside:${path}`, paths: [path], change }, LONG);
        }

        return paths;
    }

    it('keep a commit each that names its file while they are few', async () => {
        await writtenOutside(3);
        await flushCommits(repo.root());

        expect((await repo.subjects()).sort()).toEqual([
            'init repo',
            'update 0.yaml',
            'update 1.yaml',
            'update 2.yaml',
        ]);
    });

    it('go in one commit that says how many they are when there are many', async () => {
        await writtenOutside(30);
        await flushCommits(repo.root());

        expect(await repo.subjects()).toEqual(['update 30 files', 'init repo']);
        expect(await repo.dirty()).toBe('');
    });

    it('take no edit of the app along', async () => {
        await writtenOutside(30);
        await repo.write('mine.yaml', 'one\n');
        schedule('mine.yaml', ['mine.yaml'], { kind: 'update-item', name: 'mine' }, LONG);
        await flushCommits(repo.root());

        expect(await repo.subjects()).toEqual(['update item mine', 'update 30 files', 'init repo']);
        expect(await repo.lastFiles()).toEqual(['mine.yaml']);
    });

    it('go back to a key each when git refuses them', async () => {
        const folder = await plainFolder(repo);
        const paths = await writtenOutside(30, folder);

        await flushCommits(folder);

        const kept = paths.filter((path) => hasPendingCommit(folder, `outside:${path}`));

        forgetCommits(folder);
        expect(kept).toEqual(paths);
    });
});
