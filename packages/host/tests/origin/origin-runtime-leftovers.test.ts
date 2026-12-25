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
import { leaveOut } from '../support/leave-out.js';

/** As many as still get a commit each. */
const LEFT_OUT = 20;

const repo = tempRepo();

const { logger } = silentReporting();

afterEach(async () => {
    closeOriginRuntime();
    // What the origin started as it opened may still run git in the folder about to go.
    await openingSettled();
});

describe('what an origin owes its history when it opens', () => {
    it('lets a save through between two of those commits, and no two of git clash', async () => {
        const failures: unknown[] = [];
        const stop = onCommitFailed((_root, error) => failures.push(error));

        await leaveOut(repo.root(), LEFT_OUT);
        openOriginRuntime(runtimeOrigin(repo), logger);
        // The first of them is in: the rest is on its way.
        await vi.waitFor(
            async () => {
                expect((await repo.subjects()).length).toBeGreaterThan(1);
            },
            { timeout: 10_000 },
        );
        await writeInRepo(
            {
                root: repo.root(),
                path: 'saved.yaml',
                change: { kind: 'update-item', name: 'saved' },
            },
            () => repo.write('saved.yaml', 'one\n'),
        );

        const pending = await repo.dirty();

        await openingSettled();
        await flushCommits(repo.root());
        stop();

        expect(pending).toContain('note-');
        expect(failures).toEqual([]);
        expect(await repo.dirty()).toBe('');
        // The first commit of the repo, one for each file left out, and the save.
        expect(await repo.subjects()).toHaveLength(LEFT_OUT + 2);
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
