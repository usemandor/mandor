import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GitError } from '../../src/git/git-error.js';
import { run } from '../../src/git/run.js';
import { commitPaths } from '../../src/repo/commit-paths.js';
import type * as EnsureIdentity from '../../src/repo/ensure-identity.js';
import { commitIn } from '../../src/repo/ensure-identity.js';
import { initializedRepos, removeRepo, type Repo } from '../support/repo.js';

vi.mock('../../src/repo/ensure-identity.js', async (original) => {
    const real = await original<typeof EnsureIdentity>();

    return { ...real, commitIn: vi.fn(real.commitIn) };
});

const initialized = initializedRepos();

let repo: Repo;

beforeEach(async () => {
    repo = await initialized();
});

afterEach(async () => {
    await removeRepo(repo);
});

describe('a commit git does not make', () => {
    /**
     * Git says on stdout that there is nothing to commit, which is no failure to whoever calls it.
     * The index still holds the change, so it was not saved by anybody.
     */
    it('is a failure while the change is still waiting to be saved', async () => {
        const file = join(repo.root, 'mine.yaml');
        const real = await vi.importActual<typeof EnsureIdentity>(
            '../../src/repo/ensure-identity.js',
        );

        await writeFile(file, 'name: first\n', 'utf8');
        await commitPaths(repo.root, ['mine.yaml'], 'first');
        await writeFile(file, 'name: second\n', 'utf8');
        vi.mocked(commitIn).mockImplementationOnce(async (root, args) => {
            // Another hand puts the file back as it was, between the look and the commit.
            await writeFile(file, 'name: first\n', 'utf8');

            return real.commitIn(root, args);
        });

        await expect(commitPaths(repo.root, ['mine.yaml'], 'second')).rejects.toThrow(GitError);
        await expect(run(['log', '--pretty=%s', '-1'], repo.root)).resolves.toBe('first');
    });

    it('is none of ours, and no failure, when another process saved the change first', async () => {
        const file = join(repo.root, 'mine.yaml');
        const real = await vi.importActual<typeof EnsureIdentity>(
            '../../src/repo/ensure-identity.js',
        );

        await writeFile(file, 'name: first\n', 'utf8');
        vi.mocked(commitIn).mockImplementationOnce(async (root, args) => {
            await run(['commit', '-m', 'theirs'], root);

            return real.commitIn(root, args);
        });

        await expect(commitPaths(repo.root, ['mine.yaml'], 'ours')).resolves.toBe(false);
        await expect(run(['log', '--pretty=%s', '-1'], repo.root)).resolves.toBe('theirs');
    });
});
