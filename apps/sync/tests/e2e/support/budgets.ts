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
// window-ready 698 ms, working set 572 MB, heap 16.6 MB, 219 nodes. Ceiling: +30 % time, +20 %
// the rest. Re-measured 2026-10-13 with the collections package in the bundle: window-ready
// 931-965 ms, and the ceiling keeps the air the same rule gave, without stretching the rest.
// main heap: measured 2026-10-30 in the same container, 12.2 MB on two runs; ceiling +20 %.
// startup heap: measured 2026-12-13 in the container of npm run ci:e2e, 20.0 MB and 20.0 MB on two runs.
// The window retains the editor and the schema checker: warmEditorWhenIdle, the same as in
// Realtime, loads them the first moment it has nothing else to do, out of sight, so that the first
// document the user opens does not wait for them. Realtime, where the same start was measured
// without the warm-up, goes from 20.0 MB to 10.8 MB. Nothing of GraphQL is in it: its editor and
// its documentation load with their tab. The window loads the editor at its start for that wait,
// and the ceiling is the rule of this file over the new measurement: +20 %.
// nodes: measured 2026-12-30 in the same container, 391, with the heap where it was: the
// sidebar has one section more, with the handles and buttons of each, and a window with no tab
// offers what can be started in it. They are there once, whatever is open. Ceiling +20 %.
// win32: measured 2026-11-06 on windows-latest: window-ready 1663 ms, working set 417 MB, heap
// 18.2 MB, main heap 12.6 MB, 219 nodes. Same rule.
// Its page is the one of linux, so its nodes take the ceiling measured there, and so does its heap:
// 22.4 MB measured 2026-12-30 on ubuntu-latest. The ceiling before was older than the editor being
// warmed up at the start.
export const BUDGETS: Partial<Record<NodeJS.Platform, StartBudget>> = {
    linux: {
        windowReadyMs: 1000,
        workingSetMb: 690,
        heapUsedMb: 24,
        mainHeapUsedMb: 15,
        domNodes: 470,
    },
    win32: {
        windowReadyMs: 2170,
        workingSetMb: 505,
        heapUsedMb: 24,
        mainHeapUsedMb: 16,
        domNodes: 470,
    },
};

/**
 * The window-ready ceiling on a hosted runner of the CI, by platform. Its machines start the app
 * slower than the container the budgets above were measured in, and the rest of a budget does not
 * depend on the machine. A platform without an entry asserts no time on the CI.
 */
// linux: measured 2026-11-06 on ubuntu-latest, 1137 and 1158 ms; ceiling +30 %.
// win32: measured 2026-11-06 on windows-latest, 1663 ms; ceiling +30 %.
export const HOSTED_WINDOW_READY_MS: Partial<Record<NodeJS.Platform, number>> = {
    linux: 1510,
    win32: 2170,
};

/** What a window with all its tabs visited may cost, by platform. */
// linux, measured 2026-12-25 in Docker over the app with only the panel in sight mounted: forty
// visited requests leave no node of their own behind and 0.4 MB each of the window process, and
// the app takes under 4 % of a core at rest. Kept mounted, each left some 200 nodes and up to
// 2 MB. A platform without an entry is measured and written down only.
export const RUNNING_BUDGETS: Partial<Record<NodeJS.Platform, RunningCost>> = {
    linux: { hiddenTabDomNodes: 40, hiddenTabMb: 1.5, idleCpuPercent: 10 },
};
