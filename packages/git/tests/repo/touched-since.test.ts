import { rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { touchedSince } from '../../src/repo/touched-since.js';
import { commitAll } from '../../src/repo/commit-all.js';
import { headCommit } from '../../src/repo/head-commit.js';
import { run } from '../../src/git/run.js';
import { withFixedIdentity } from '../support/git-environment.js';
import { createRepo, initializedRepos, removeRepo, type Repo } from '../support/repo.js';

const copies = initializedRepos((root) => writeFile(join(root, 'a.txt'), 'one\n', 'utf8'));

let repo: Repo;

beforeEach(async () => {
    withFixedIdentity();
    repo = await copies();
});

afterEach(async () => {
    await removeRepo(repo);
});

describe('what the history holds since a commit', () => {
    it('names what was added, changed and taken away, and nothing still pending', async () => {
        const before = await headCommit(repo.root);

        await rm(join(repo.root, 'a.txt'));
        await writeFile(join(repo.root, 'b.txt'), 'two\n', 'utf8');
        await commitAll(repo.root, 'outside');
        await writeFile(join(repo.root, 'c.txt'), 'three\n', 'utf8');

        expect((await touchedSince(repo.root, before)).toSorted()).toEqual(['a.txt', 'b.txt']);
        expect(await headCommit(repo.root)).not.toBe(before);
    });

    /** What came and went between two looks was seen on the screen all the same. */
    it('names a file that was added and taken away again since then', async () => {
        const before = await headCommit(repo.root);

        await writeFile(join(repo.root, 'b.txt'), 'two\n', 'utf8');
        await commitAll(repo.root, 'add');
        await rm(join(repo.root, 'b.txt'));
        await commitAll(repo.root, 'remove');

        expect(await touchedSince(repo.root, before)).toEqual(['b.txt']);
    });

    it('names every file git holds when there was no commit to look from', async () => {
        expect(await touchedSince(repo.root, null)).toContain('a.txt');
    });

    it('answers no commit for a repo that has none', async () => {
        const empty = await createRepo();

        await run(['init'], empty.root);

        expect(await headCommit(empty.root)).toBeNull();
        expect(await touchedSince(empty.root, null)).toEqual([]);

        await removeRepo(empty);
    });
});
