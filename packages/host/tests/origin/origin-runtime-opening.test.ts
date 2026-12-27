import type * as Git from '@mandor/git';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
    closeOriginRuntime,
    openingSettled,
    openOriginRuntime,
} from '../../src/origin/origin-runtime.js';
import { silentReporting } from '../../src/testing/handler-harness.js';
import { runtimeOrigin, tempRepo } from '../repo/support/temp-repo.js';

/** The read of the commit the origin opens on: whether it began, and its answer when told. */
const read = vi.hoisted(() => ({
    asked: Promise.withResolvers<undefined>(),
    answer: Promise.withResolvers<string | null>(),
}));

vi.mock('@mandor/git', async () => ({
    ...(await vi.importActual<typeof Git>('@mandor/git')),
    headCommit: () => {
        read.asked.resolve(undefined);

        return read.answer.promise;
    },
}));

const repo = tempRepo();

const { logger } = silentReporting();

afterEach(async () => {
    read.answer.resolve(null);
    closeOriginRuntime();
    await openingSettled();
});

describe('waiting for what an origin started as it opened', () => {
    it('waits for the read of the commit it opens on, even once the origin is closed', async () => {
        let settled = false;

        openOriginRuntime(runtimeOrigin(repo), logger);
        await read.asked.promise;
        closeOriginRuntime();

        const opening = openingSettled().then(() => {
            settled = true;
        });

        // Everything else it started had its turn before that read: only the read is left.
        await new Promise((resolve) => setImmediate(resolve));
        expect(settled).toBe(false);

        read.answer.resolve(null);
        await opening;
        expect(settled).toBe(true);
    });
});
