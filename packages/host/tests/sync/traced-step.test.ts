import { GitError } from '@mandor/git';
import type { OriginSyncStateName } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { tracedStep } from '../../src/sync/traced-step.js';

type Outcome = Error | OriginSyncStateName;

/** A step that goes through the outcomes in order, and the lines the log gets of them. */
function traced(outcomes: Outcome[]) {
    const lines: [string, string][] = [];
    const left = [...outcomes];
    const step = tracedStep(
        () => {
            const next = left.shift() ?? 'clean';

            return next instanceof Error ? Promise.reject(next) : Promise.resolve(next);
        },
        {
            log: (level, message) => lines.push([level, message]),
            flush: () => Promise.resolve(),
        },
    );

    return { lines, step };
}

async function runAll(step: () => Promise<OriginSyncStateName>, times: number): Promise<void> {
    for (let index = 0; index < times; index += 1) {
        await step().catch(() => undefined);
    }
}

describe('the trace a failed step leaves', () => {
    it('warns once with the reason, not once per retry', async () => {
        const down = new Error('no network');
        const { lines, step } = traced([down, down, down]);

        await runAll(step, 3);

        expect(lines).toEqual([['warn', expect.stringContaining('no network')]]);
    });

    it('warns again when the cause changes, and after a step that worked', async () => {
        const down = new Error('no network');
        const denied = new GitError('git-failed', 'denied');
        const { lines, step } = traced([down, denied, denied, 'clean', denied]);

        await runAll(step, 5);

        expect(lines).toEqual([
            ['warn', expect.stringContaining('no network')],
            ['warn', expect.stringContaining('denied')],
            ['warn', expect.stringContaining('denied')],
        ]);
    });

    it('hands the loop what the step answered, its failure included', async () => {
        const down = new Error('no network');
        const { step } = traced(['behind', down]);

        await expect(step()).resolves.toBe('behind');
        await expect(step()).rejects.toBe(down);
    });

    it('writes no credential of an address it quotes', async () => {
        const { lines, step } = traced([
            new GitError(
                'git-failed',
                "fatal: unable to access 'https://ana:s3cr3t-t0ken@example.com/team.git/'",
            ),
        ]);

        await runAll(step, 1);

        expect(lines[0]?.[1]).toContain('https://example.com/team.git/');
        expect(lines[0]?.[1]).not.toContain('s3cr3t-t0ken');
        expect(lines[0]?.[1]).not.toContain('ana');
    });
});
