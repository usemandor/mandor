import type * as Fs from 'node:fs';

import { afterEach, describe, expect, it, vi } from 'vitest';

import {
    closeOriginRuntime,
    isFollowing,
    openingSettled,
    openOriginRuntime,
} from '../../src/origin/origin-runtime.js';
import { silentReporting } from '../../src/testing/handler-harness.js';
import { runtimeOrigin, tempRepo } from '../repo/support/temp-repo.js';

/** A system past its inotify limit: it refuses every watch. */
vi.mock('node:fs', async () => ({
    ...(await vi.importActual<typeof Fs>('node:fs')),
    watch: () => {
        throw new Error('ENOSPC: System limit for number of file watchers reached');
    },
}));

const repo = tempRepo();

afterEach(async () => {
    closeOriginRuntime();
    await openingSettled();
});

describe('an origin whose files cannot be watched', () => {
    it('opens all the same, with a line in the log', () => {
        const { logger } = silentReporting();
        const log = vi.spyOn(logger, 'log');

        openOriginRuntime(runtimeOrigin(repo), logger);

        expect(isFollowing(repo.root())).toBe(true);
        expect(log).toHaveBeenCalledWith('warn', expect.stringContaining('ENOSPC'));
    });
});
