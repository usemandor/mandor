import type { RunningCost } from '../../../../../packages/host/tests/support/running-cost.js';

/** What a start of the app may cost on one platform, and what the window may weigh at rest. */
export type StartBudget = {
    /** Milliseconds from the start of the process to the window drawing what it restored. */
    windowReadyMs: number;
    /** Everything the system sees of the app, in MB. */
    workingSetMb: number;
    /** What the JS of the window retains once the garbage is gone, in MB. */
    heapUsedMb: number;
    /** What the JS of main retains once the garbage is gone, in MB. */
    mainHeapUsedMb: number;
    /** Nodes of the DOM of the window at rest. */
    domNodes: number;
};

/**
 * The ceilings, by platform. A platform without an entry is measured and written down in the
 * report of the run, and nothing is asserted: a number nobody measured there would be a guess.
 */
// linux: measured 2026-10-09 in the container of `npm run ci:e2e` (Ubuntu 24.04, Electron headless):
// window-ready 578 ms, working set 561 MB, heap 16.3 MB, 249 nodes. Ceiling: +30 % time, +20 %
// the rest.
// main heap: measured 2026-10-30 in the same container, 8.4 MB on two runs; ceiling +20 %.
// startup heap: measured 2026-12-13 in the container of npm run ci:e2e, 20.0 MB and 20.0 MB on two runs.
// The window retains the editor and the schema checker: warmEditorWhenIdle loads them the first
// moment it has nothing else to do, out of sight, so that the first document the user opens does
// not wait for them. They are 9.2 MB of the 20.0: the same start without the warm-up measures
// 10.8 MB. Nothing of GraphQL is in it: its editor and its documentation load with their tab. The
// window loads the editor at its start for that wait, and the ceiling is the rule of this file
// over the new measurement: +20 %.
// nodes: measured 2026-12-30 in the same container, 416 on two runs, with the heap where it was: the
// sidebar has one section more, with the handles and buttons of each, and a window with no tab
// offers what can be started in it. They are there once, whatever is open. Ceiling +20 %.
// win32: measured 2026-11-06 on windows-latest, on two runs: window-ready 1234-1620 ms, working set
// 402 MB, heap 18.3 MB, main heap 8.7 MB, 222 nodes. Same rule, over the highest of each.
// Its page is the one of linux, so its nodes take the ceiling measured there, and so does its heap:
// measured 2026-12-30 on windows-latest, 22.3 MB on two runs, against 22.4 MB on ubuntu-latest. The
// ceiling before was older than the editor being warmed up at the start.
export const BUDGETS: Partial<Record<NodeJS.Platform, StartBudget>> = {
    linux: {
        windowReadyMs: 760,
        workingSetMb: 680,
        heapUsedMb: 24,
        mainHeapUsedMb: 11,
        domNodes: 500,
    },
    win32: {
        windowReadyMs: 2110,
        workingSetMb: 490,
        heapUsedMb: 24,
        mainHeapUsedMb: 11,
        domNodes: 500,
    },
};

/**
 * The window-ready ceiling on a hosted runner of the CI, by platform. Its machines start the app
 * slower than the container the budgets above were measured in, and the rest of a budget does not
 * depend on the machine. A platform without an entry asserts no time on the CI.
 */
// linux: measured 2026-11-06 on ubuntu-latest, 1050 and 1093 ms; ceiling +30 %.
// win32: measured 2026-11-06 on windows-latest, 1234 and 1620 ms; ceiling +30 %.
export const HOSTED_WINDOW_READY_MS: Partial<Record<NodeJS.Platform, number>> = {
    linux: 1430,
    win32: 2110,
};

/** What a window with all its tabs visited may cost, by platform. */
// linux, measured 2026-12-25 in Docker over the app with only the panel in sight mounted: twenty
// quiet connections take 1.5 to 3.9 % of a core at rest. A tab kept mounted leaves some 200
// nodes and up to 2 MB of the window process; the ceilings sit between the two, with room for
// the noise of the system. A platform without an entry is measured and written down only.
export const RUNNING_BUDGETS: Partial<Record<NodeJS.Platform, RunningCost>> = {
    linux: { hiddenTabDomNodes: 40, hiddenTabMb: 1.5, idleCpuPercent: 10 },
};
