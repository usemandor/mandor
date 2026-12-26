import { everyTurnOver } from '@mandor/store-fs';
import { describe, expect, it } from 'vitest';

import { activeOriginRoot, setActiveOrigin } from '../../src/origin/active-origin.js';
import { leaveActiveOrigin } from '../../src/origin/leave-active-origin.js';
import {
    closeOriginRuntime,
    openingSettled,
    openOriginRuntime,
} from '../../src/origin/origin-runtime.js';
import { hasPendingCommit, scheduleCommit } from '../../src/repo/commit-scheduler.js';
import { silentReporting } from '../../src/testing/handler-harness.js';
import { LONG_CALM, runtimeOrigin, tempRepo } from '../repo/support/temp-repo.js';
import { leaveOut } from '../support/leave-out.js';

/** As many as still get a commit each. */
const LEFT_OUT = 20;

const repo = tempRepo();

const { logger } = silentReporting();

describe('leaving the active origin', () => {
    it('commits what the origin still owes and leaves the window between origins', async () => {
        setActiveOrigin({ id: 'team', kind: 'remote', name: 'Team', root: repo.root() });
        await repo.write('a.yaml', 'one\n');
        scheduleCommit(
            {
                root: repo.root(),
                key: 'a.yaml',
                paths: ['a.yaml'],
                change: { kind: 'update-item', name: 'a' },
            },
            LONG_CALM,
        );

        await leaveActiveOrigin();

        expect(hasPendingCommit(repo.root(), 'a.yaml')).toBe(false);
        expect(await repo.subjects()).toEqual(['update item a', 'init repo']);
        expect(activeOriginRoot()).toBeNull();
    });

    /**
     * A switch waits for none of them: they are still on disk. Whoever takes the directory next (a
     * switch, a removal) must still find no git running in it.
     */
    it('leaves what opening still owes for the next one, with no git running behind', async () => {
        await leaveOut(repo.root(), LEFT_OUT);
        setActiveOrigin({ id: 'local', kind: 'local', name: 'Local', root: repo.root() });
        openOriginRuntime(runtimeOrigin(repo), logger);

        await leaveActiveOrigin();

        const left = await repo.dirty();
        const made = await repo.subjects();

        await everyTurnOver();

        expect(left).not.toBe('');
        expect(await repo.subjects()).toEqual(made);

        openOriginRuntime(runtimeOrigin(repo), logger);
        await openingSettled();

        expect(await repo.dirty()).toBe('');
        expect(await repo.subjects()).toHaveLength(LEFT_OUT + 1);
        closeOriginRuntime();
    });

    it('does nothing while the window is between origins', async () => {
        await leaveActiveOrigin();

        expect(activeOriginRoot()).toBeNull();
    });
});
