import { rm } from 'node:fs/promises';

import { expect, test, type ElectronApplication, type Page } from '@playwright/test';

import {
    expectBackAfterRounds,
    settledMemory,
    type ExpectNoDrift,
    type WaitUntil,
} from '../../../../packages/host/tests/support/memory-drift.js';
import type { MemorySample } from '../../../../packages/host/tests/support/process-memory.js';
import {
    cpuPercentAtRest,
    hiddenTabCost,
    overBudget,
    type RunningCost,
} from '../../../../packages/host/tests/support/running-cost.js';
import { RUNNING_BUDGETS } from './support/budgets.js';
import { launch, makeSandbox } from './support/launch-app.js';
import { startLocalHttpServer, type LocalHttpServer } from './support/local-http-server.js';
import { GROUPS, itemName, layOutWorkload, TABS_PER_GROUP } from './support/workload.js';

/**
 * The promise of a long session, on Sync: twenty requests in four groups, a working day of sends,
 * close everything, and no tab leaves anything behind. A working day is a
 * volume and not a clock: forty sends a minute for the better part of an hour is 2 000 sends of a
 * response of four kilobytes, which is what is sent here as fast as the server answers.
 *
 * Under load the heap is held to what it held after a first stretch of sends: they build the viewer
 * of each group and have V8 compile the code a send runs through, some 8 MB that come once however
 * long the day is. From there the day adds nothing: 2 000 sends more were measured at 0.4 MB.
 */
const SENDS = 2_000;
/** The first stretch, left out of the day: by its end the code of a send is compiled. */
const WARM_UP_SENDS = 1_000;
/** How many requests each round opens again once the day is over, and how many rounds there are. */
const REOPENED = 5;
const ROUNDS = 3;
/** The room the heap under load has over what it held at the end of the first stretch. */
const LOAD_MARGIN = 0.1;

const until: WaitUntil = (ready) => expect.poll(ready, { timeout: 60_000 }).toBe(true);
const noDrift: ExpectNoDrift = (drift) => expect.poll(drift, { timeout: 60_000 }).toEqual([]);

// The budget is long on purpose: it is two starts of the app and 2 000 sends through a window on
// a runner of two cores, and a shorter one would read a slow machine as a leak.
test.setTimeout(10 * 60_000);

function urlOf(page: Page) {
    return page.getByRole('textbox', { name: 'URL' });
}

function requestTabs(page: Page) {
    return page.getByRole('tab', { name: /^req-/ });
}

async function expectWorkloadRestored(page: Page): Promise<void> {
    await expect(page.locator('.dv-groupview')).toHaveCount(GROUPS);
    await expect(requestTabs(page)).toHaveCount(GROUPS * TABS_PER_GROUP);
    await expect(urlOf(page)).toHaveCount(GROUPS);
}

/**
 * Sends from the request in front of one group, one at a time, each waited for by its count. The
 * four groups are too narrow for the button to be clear of its neighbour, so the click is
 * dispatched to it and not made at its centre.
 */
async function sendFrom(
    page: Page,
    server: LocalHttpServer,
    group: number,
    count: number,
): Promise<void> {
    const send = page
        .locator('.dv-groupview')
        .nth(group)
        .getByRole('button', { exact: true, name: 'Send' });

    for (let sent = 0; sent < count; sent += 1) {
        const expected = server.answers() + 1;

        await send.dispatchEvent('click');
        await expect
            .poll(server.answers, { intervals: [10, 25, 50], timeout: 30_000 })
            .toBe(expected);
    }
}

/** Sends `count` from the request in front of each group, one group after the other. */
async function sendFromEachGroup(
    page: Page,
    server: LocalHttpServer,
    count: number,
): Promise<void> {
    for (let group = 0; group < GROUPS; group += 1) {
        await sendFrom(page, server, group, count);
    }
}

/**
 * Walks every group round its strip, sending once from each tab behind the one in front: the
 * groups are too narrow to click a tab of theirs by name, and on a small screen their URL too.
 */
async function sendFromEveryHiddenTab(page: Page, server: LocalHttpServer): Promise<void> {
    for (let group = 0; group < GROUPS; group += 1) {
        await page
            .locator('.dv-groupview')
            .nth(group)
            .getByRole('textbox', { name: 'URL' })
            .focus();

        for (let seat = 1; seat < TABS_PER_GROUP; seat += 1) {
            const name = itemName(group * TABS_PER_GROUP + seat);

            await page.keyboard.press('ControlOrMeta+PageDown');
            await expect(page.getByRole('tab', { name })).toHaveAttribute('aria-selected', 'true');
            await sendFrom(page, server, group, 1);
        }
    }
}

/** What each tab left out of sight costs, with a response in it, and the window at rest. */
async function measureRunningCost(
    { app, page }: { app: ElectronApplication; page: Page },
    server: LocalHttpServer,
): Promise<RunningCost> {
    await expectWorkloadRestored(page);
    await sendFromEachGroup(page, server, 1);

    const shown = await settledMemory(app, page, until);

    await sendFromEveryHiddenTab(page, server);

    const visited = await settledMemory(app, page, until);
    const hidden = hiddenTabCost(shown, visited, GROUPS * (TABS_PER_GROUP - 1));

    return { ...hidden, idleCpuPercent: await cpuPercentAtRest(app) };
}

/**
 * Closes every tab of the window, one by one, the first of the strip each time. The tab is what is
 * clicked: a point inside the panel lands on whatever the size of the window puts there.
 */
async function closeEveryTab(page: Page, open = GROUPS * TABS_PER_GROUP): Promise<void> {
    for (let left = open - 1; left >= 0; left -= 1) {
        await requestTabs(page).first().click();
        await page.keyboard.press('ControlOrMeta+KeyW');
        await expect(requestTabs(page)).toHaveCount(left);
    }
}

/** Opens some requests from the tree, sends once from each so its answer weighs, and closes them. */
async function openSendAndClose(page: Page, server: LocalHttpServer): Promise<void> {
    for (let index = 0; index < REOPENED; index += 1) {
        const name = itemName(index);

        // Twice, or the next one would take the tab of this one: a single click only looks.
        await page.getByRole('treeitem', { exact: true, name }).dblclick();
        await expect(page.getByRole('tab', { name })).toHaveAttribute('aria-selected', 'true');
        await sendFrom(page, server, 0, 1);
    }

    await closeEveryTab(page, REOPENED);
}

/** What the heap may hold under load: what it held once warm, and a margin. */
function loadCeilingMb(warm: MemorySample): number {
    return warm.heapUsedMb * (1 + LOAD_MARGIN);
}

/** The same for main: every send goes through it, and none of them may stay there. */
function mainLoadCeilingMb(warm: MemorySample): number {
    return warm.mainHeapUsedMb * (1 + LOAD_MARGIN);
}

type Readings = {
    base: MemorySample;
    warm: MemorySample;
    loaded: MemorySample;
    closed: MemorySample;
};

/**
 * Opens the window, warms it up, takes the day's sends and closes every tab: the four readings of
 * the promise.
 */
async function liveThroughTheDay(
    { app, page }: { app: ElectronApplication; page: Page },
    server: LocalHttpServer,
): Promise<Readings> {
    await expectWorkloadRestored(page);

    const base = await settledMemory(app, page, until);

    await sendFromEachGroup(page, server, WARM_UP_SENDS / GROUPS);

    const warm = await settledMemory(app, page, until);

    await sendFromEachGroup(page, server, SENDS / GROUPS);

    const loaded = await settledMemory(app, page, until);

    await closeEveryTab(page);

    return { base, warm, loaded, closed: await settledMemory(app, page, until) };
}

type Running = { app: ElectronApplication; page: Page };

/** The window of the workload over its server, both gone when `use` is done with them. */
async function onWorkload(use: (window: Running, server: LocalHttpServer) => Promise<void>) {
    const sandbox = await makeSandbox();
    const server = await startLocalHttpServer();
    let running: ElectronApplication | undefined;

    try {
        await layOutWorkload(sandbox, `${server.origin}/answer`);

        const window = await launch(sandbox.userDataDir, sandbox.defaultRepoRoot);

        running = window.app;
        await use(window, server);
    } finally {
        if (running !== undefined) {
            await running.close();
        }

        await server.close();
        await rm(sandbox.root, { force: true, maxRetries: 10, recursive: true });
    }
}

test('twenty requests and a day of sends leave nothing behind @medida', async () => {
    await onWorkload(async (window, server) => {
        const { base, warm, loaded, closed } = await liveThroughTheDay(window, server);
        const { page } = window;

        test.info().annotations.push({
            type: 'measured',
            description: JSON.stringify({
                base,
                warm,
                loaded,
                closed,
                ceiling: loadCeilingMb(warm),
                mainCeiling: mainLoadCeilingMb(warm),
            }),
        });
        expect(loaded.heapUsedMb).toBeLessThanOrEqual(loadCeilingMb(warm));
        expect(loaded.mainHeapUsedMb).toBeLessThanOrEqual(mainLoadCeilingMb(warm));
        // The window that opened had not run a send yet: the code of one, loaded once and kept, is
        // most of what it is short of. So what a closed tab leaves is read against closed tabs.
        expect(closed.heapUsedMb).toBeLessThan(warm.heapUsedMb);
        expect(closed.domNodes).toBeLessThan(base.domNodes);
        await expectBackAfterRounds(
            { ...window, noDrift, until },
            () => openSendAndClose(page, server),
            ROUNDS,
        );
    });
});

test('a tab out of sight and a window at rest cost no more than their budget @medida', async () => {
    await onWorkload(async (window, server) => {
        const cost = await measureRunningCost(window, server);

        test.info().annotations.push({ type: 'measured', description: JSON.stringify(cost) });
        expect(overBudget(cost, RUNNING_BUDGETS[process.platform])).toEqual([]);
    });
});
