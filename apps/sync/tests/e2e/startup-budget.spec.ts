import { rm } from 'node:fs/promises';

import { expect, test } from '@playwright/test';

import {
    measureStarts,
    reportRetainers,
    type WaitUntil,
} from '../../../../packages/host/tests/support/measure-start.js';
import { BUDGETS, HOSTED_WINDOW_READY_MS, type StartBudget } from './support/budgets.js';
import { launch, makeSandbox } from './support/launch-app.js';

// skip-policy: macOS e2e runs by label only; no budget was measured there
test.skip(process.platform === 'darwin', 'macOS e2e runs by label only; no budget was measured');

/**
 * Every figure against its ceiling, each one reported even when another is over. The time of a
 * hosted runner has a ceiling of its own: its machines are not the container the rest was
 * measured in.
 */
function expectInsideBudget(measured: StartBudget): void {
    const budget = BUDGETS[process.platform];

    if (budget === undefined) {
        return;
    }

    const readyCeiling =
        process.env['CI'] === undefined
            ? budget.windowReadyMs
            : HOSTED_WINDOW_READY_MS[process.platform];

    if (readyCeiling !== undefined) {
        expect.soft(measured.windowReadyMs).toBeLessThanOrEqual(readyCeiling);
    }

    expect.soft(measured.workingSetMb).toBeLessThanOrEqual(budget.workingSetMb);
    expect.soft(measured.heapUsedMb).toBeLessThanOrEqual(budget.heapUsedMb);
    expect.soft(measured.mainHeapUsedMb).toBeLessThanOrEqual(budget.mainHeapUsedMb);
    expect.soft(measured.domNodes).toBeLessThanOrEqual(budget.domNodes);
}

const until: WaitUntil = (ready) => expect.poll(ready).toBe(true);

/** The report keeps who holds the heap, and so does the log of the CI, which prints no attachment. */
async function attachRetainers(text: string): Promise<void> {
    await test.info().attach('heap-retainers', { body: text, contentType: 'text/plain' });
    console.log(`heap retainers on ${process.platform}:\n${text}`);
}

test('a start of the app and the window at rest stay inside the budget @medida', async () => {
    const { defaultRepoRoot, root, userDataDir } = await makeSandbox();

    try {
        const start = { open: () => launch(userDataDir, defaultRepoRoot), until, userDataDir };
        const measured = await measureStarts(userDataDir, start.open, until);

        test.info().annotations.push({ type: 'measured', description: JSON.stringify(measured) });
        // The line reporter prints no annotation, and a new ceiling is read from the log of the CI.
        console.log(`measured on ${process.platform}: ${JSON.stringify(measured)}`);
        await reportRetainers(
            { ceilingMb: BUDGETS[process.platform]?.heapUsedMb, usedMb: measured.heapUsedMb },
            start,
            attachRetainers,
        );
        expectInsideBudget(measured);
    } finally {
        await rm(root, { force: true, maxRetries: 10, recursive: true });
    }
});
