import { afterEach, describe, expect, it, vi } from 'vitest';

import {
    closeOriginRuntime,
    openingSettled,
    openOriginRuntime,
} from '../../src/origin/origin-runtime.js';
import { onCommitFailed } from '../../src/repo/commit-events.js';
import { flushCommits } from '../../src/repo/commit-scheduler.js';
import { writeInRepo } from '../../src/repo/write-in-repo.js';
import { silentReporting } from '../../src/testing/handler-harness.js';
import { runtimeOrigin, tempRepo } from '../repo/support/temp-repo.js';
import { LONG_STEM, leaveOut } from '../support/leave-out.js';
import { dirtyFiles } from '../support/repo-history.js';

/** Enough, with names this long, that git is handed them in several parts. */
const LEFT_OUT = 800;

const repo = tempRepo();

const { logger } = silentReporting();

afterEach(async () => {
    closeOriginRuntime();
    // What the origin started as it opened may still run git in the folder about to go.
    await openingSettled();
});

describe('what an origin owes its history when it opens', () => {
    it('lets a save through between two parts of that commit, and no two of git clash', async () => {
        const failures: unknown[] = [];
        // Another file's repo may fail late, once its folder is gone: only this one is judged.
        const stop = onCommitFailed((root, error) => {
            if (root === repo.root()) {
                failures.push(error);
            }
        });

        await leaveOut(repo.root(), LEFT_OUT, LONG_STEM);
        openOriginRuntime(runtimeOrigin(repo), logger);
        // The first of them are in the index: the rest is on its way.
        await vi.waitFor(
            async () => {
                expect(await dirtyFiles(repo.root())).toContainEqual(expect.stringMatching(/^A /u));
            },
            { interval: 10, timeout: 20_000 },
        );
        await writeInRepo(
            {
                root: repo.root(),
                path: 'saved.yaml',
                change: { kind: 'update-item', name: 'saved' },
            },
            () => repo.write('saved.yaml', 'one\n'),
        );

        const made = await repo.subjects();

        await openingSettled();
        await flushCommits(repo.root());
        stop();

        expect(made).toEqual(['init repo']);
        expect(failures).toEqual([]);
        expect(await repo.dirty()).toBe('');
        // The first commit of the repo, one for all that was left out, and the save.
        expect((await repo.subjects()).sort()).toEqual([
            'init repo',
            `update ${String(LEFT_OUT)} files`,
            'update item saved',
        ]);
    });

    /** Nothing is brought over, or sent from, a tree whose history is half written. */
    it('asks nothing of the remote while the tree still holds what it owes', async () => {
        const seen: string[] = [];

        await leaveOut(repo.root(), LEFT_OUT);
        openOriginRuntime(runtimeOrigin(repo), logger, {
            name: 'Team',
            kind: 'remote',
            access: async () => {
                seen.push(await repo.dirty());

                throw new Error('no network');
            },
        });
        await openingSettled();
        await vi.waitFor(
            () => {
                expect(seen).not.toHaveLength(0);
            },
            { timeout: 10_000 },
        );

        expect(seen[0]).toBe('');
    });
});
