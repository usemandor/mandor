import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

import { initRepo } from '@mandor/git';
import { turnOver } from '@mandor/store-fs';
import { afterEach, beforeEach } from 'vitest';

import { flushCommits, forgetCommits } from '../../../src/repo/commit-scheduler.js';
import { copiedRepo } from '../../support/copied-repo.js';

const exec = promisify(execFile);

/** A calm no test outlives: what is scheduled with it only commits when the test says so. */
export const LONG_CALM = 600_000;

export type TempRepo = {
    root: () => string;
    /** Writes a file under the repo, the way a handler writes before it asks for a commit. */
    write: (path: string, text: string) => Promise<void>;
    /** Subjects of the history, newest first, once the turns asked of the repo are over. */
    subjects: () => Promise<string[]>;
    /** The same as it stands this instant, for a look taken from inside a turn. */
    subjectsNow: () => Promise<string[]>;
    /** What `git status --porcelain` says: empty when every write is committed. */
    dirty: () => Promise<string>;
    /** Paths the newest commit touched. */
    lastFiles: () => Promise<string[]>;
    /** Paths one commit touched. */
    filesOf: (commit: string) => Promise<string[]>;
};

/** The folder beside the repo that is no repo yet. */
const PLAIN = 'plain';

/** Points git at configuration files that do not exist, beside `dir`. */
function isolated(dir: string): void {
    // The suite has to see the same git on every machine, whatever the developer keeps in
    // their own configuration files.
    process.env['GIT_CONFIG_GLOBAL'] = join(dir, 'no-global-config');
    process.env['GIT_CONFIG_SYSTEM'] = join(dir, 'no-system-config');
}

/**
 * Leaves nothing of a folder about to go in the scheduler: a commit it still waits for, or one
 * git refused and is tried again, would fail in the middle of the next test file.
 */
async function letGoOfCommits(folder: string): Promise<void> {
    forgetCommits(folder);
    await flushCommits(folder);
    forgetCommits(folder);
}

/**
 * A real repo on disk with its first commit made, one per test: made once for the file and
 * copied for each. The scheduler of commits is about what ends up in `git log`, so the suite
 * asks git and not a double of it.
 */
export function tempRepo(): TempRepo {
    const freshRepo = copiedRepo(async (made) => {
        isolated(join(made, '..'));
        await initRepo(made);
    });
    let base = '';
    let root = '';

    async function git(args: string[]): Promise<string[]> {
        const { stdout } = await exec('git', args, { cwd: root });

        return stdout.split('\n').filter((line) => line !== '');
    }

    /** A change of shape is answered before its commit, so a look at the history waits for it. */
    async function history(args: string[]): Promise<string[]> {
        await turnOver(root);

        return git(args);
    }

    function filesOf(commit: string): Promise<string[]> {
        return history(['show', '--name-only', '--pretty=format:', commit]);
    }

    beforeEach(async () => {
        base = await mkdtemp(join(tmpdir(), 'mandor-turn-'));
        root = await freshRepo(join(base, 'work'));
        isolated(base);
    });

    // On Windows a git that just exited, or the scanner of the system, can still hold the folder
    // for a moment: the removal answers EBUSY and is tried again, as a person would.
    afterEach(async () => {
        await letGoOfCommits(root);
        await letGoOfCommits(join(base, PLAIN));
        await rm(base, { recursive: true, force: true, maxRetries: 10 });
    });

    return {
        root: () => root,
        write: (path, text) => writeFile(join(root, path), text, 'utf8'),
        subjects: () => history(['log', '--pretty=%s']),
        subjectsNow: () => git(['log', '--pretty=%s']),
        // Without a lock: a commit on its way must not be refused because a test was looking.
        dirty: async () =>
            (await history(['--no-optional-locks', 'status', '--porcelain'])).join('\n'),
        lastFiles: () => filesOf('HEAD'),
        filesOf,
    };
}

/**
 * The origin the runtime follows for a repo of a test: its user data sits beside it, where the
 * store of secrets would keep its file, and nothing in the repo is the store's.
 */
export function runtimeOrigin(repo: TempRepo): { root: string; id: string; userDataDir: string } {
    return { root: repo.root(), id: 'local', userDataDir: join(repo.root(), '..', 'user-data') };
}

/** A folder beside the repo that is no repo yet: git refuses a commit that asks for it. */
export async function plainFolder(repo: TempRepo): Promise<string> {
    const folder = join(repo.root(), '..', PLAIN);

    await mkdir(folder);
    await writeFile(join(folder, 'a.yaml'), 'one\n', 'utf8');

    return folder;
}
