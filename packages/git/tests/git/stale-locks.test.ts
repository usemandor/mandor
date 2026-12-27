import { stat, utimes, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { GitError } from '../../src/git/git-error.js';
import { removeStaleLocks } from '../../src/git/stale-locks.js';
import { commitPaths } from '../../src/repo/commit-paths.js';
import { status } from '../../src/repo/status.js';
import { withFixedIdentity } from '../support/git-environment.js';
import { initializedRepos, removeRepo, type Repo } from '../support/repo.js';

const MINUTE = 60_000;
const initialized = initializedRepos();

let repo: Repo;

beforeEach(async () => {
    withFixedIdentity();
    repo = await initialized();
});

afterEach(async () => {
    await removeRepo(repo);
});

async function lockLeft(minutes: number, text = ''): Promise<string> {
    const lock = join(repo.root, '.git', 'index.lock');
    const then = new Date(Date.now() - minutes * MINUTE);

    await writeFile(lock, text, 'utf8');
    await utimes(lock, then, then);

    return lock;
}

describe('a lock a git left when it was killed (stale-locks)', () => {
    /** The command line of an agent was cut in the middle of a write: nothing was saved after it. */
    it('does not keep the next change out of the history', async () => {
        const lock = await lockLeft(2);

        await writeFile(join(repo.root, 'doc.md'), 'one', 'utf8');

        await expect(commitPaths(repo.root, ['doc.md'], 'save doc')).resolves.toBe(true);
        expect((await status(repo.root)).clean).toBe(true);
        await expect(stat(lock)).rejects.toThrow();
    });

    it('is left alone while its writer may be alive', async () => {
        const gitDir = join(repo.root, '.git');

        await lockLeft(0);
        await expect(removeStaleLocks(gitDir)).resolves.toBe(false);

        // A person with the editor of `git commit -a` open: the lock already holds the index.
        await lockLeft(5, 'DIRC');
        await expect(removeStaleLocks(gitDir)).resolves.toBe(false);

        await lockLeft(11, 'DIRC');
        await expect(removeStaleLocks(gitDir)).resolves.toBe(true);
    });

    it('refuses the write, saying why, while the lock is held', async () => {
        await lockLeft(0);
        await writeFile(join(repo.root, 'doc.md'), 'one', 'utf8');

        const refusal: unknown = await commitPaths(repo.root, ['doc.md'], 'save doc').catch(
            (error: unknown) => error,
        );

        expect(refusal).toBeInstanceOf(GitError);
        expect(refusal).toHaveProperty('detail', expect.stringContaining('index.lock'));
    });
});
