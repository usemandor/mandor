import type { MemorySample } from './process-memory.js';

type Usage = { cpu: { cumulativeCPUUsage?: number | undefined }; pid: number };

/** What it needs of the Electron application: to run a function inside main. */
export type TimedApp = {
    evaluate: (
        run: (electron: { app: { getAppMetrics: () => Usage[] } }) => Usage[],
    ) => Promise<unknown>;
};

/** What a window with work open costs the machine, and also the ceilings it is held to. */
export type RunningCost = {
    /** Nodes of the DOM a tab out of sight leaves behind. */
    hiddenTabDomNodes: number;
    /** What a tab out of sight adds to the process of the window, in MB of the system. */
    hiddenTabMb: number;
    /** The processor all processes of the app take with nothing happening, in % of one core. */
    idleCpuPercent: number;
};

/** How long a window at rest is watched: shorter, one garbage collection decides the number. */
const AT_REST_MS = 10_000;

const NAMES: Record<keyof RunningCost, string> = {
    hiddenTabDomNodes: 'DOM nodes of a hidden tab',
    hiddenTabMb: 'MB of a hidden tab',
    idleCpuPercent: 'processor at rest (%)',
};

function tenth(value: number): number {
    return Math.round(value * 10) / 10;
}

function rest(): Promise<void> {
    return new Promise((done) => {
        // timing-policy: the time is what is measured, the processor spent while nothing happens
        setTimeout(done, AT_REST_MS);
    });
}

/** Runs inside main, so it names nothing of this module. */
function readUsage({ app }: { app: { getAppMetrics: () => Usage[] } }): Usage[] {
    return app.getAppMetrics();
}

/** Seconds of processor each process of the app has spent since it started. */
async function spentBy(app: TimedApp): Promise<Map<number, number>> {
    const usage = (await app.evaluate(readUsage)) as Usage[];

    return new Map(usage.map(({ cpu, pid }) => [pid, cpu.cumulativeCPUUsage ?? 0]));
}

/** The processor the whole app takes while `wait` lasts, in % of one core. */
export async function cpuPercentAtRest(
    app: TimedApp,
    wait: () => Promise<void> = rest,
): Promise<number> {
    const before = await spentBy(app);
    const from = Date.now();

    await wait();

    const seconds = (Date.now() - from) / 1000;
    const after = await spentBy(app);
    const spent = [...after].reduce((sum, [pid, total]) => sum + total - (before.get(pid) ?? 0), 0);

    return tenth((spent / seconds) * 100);
}

/** What each of the `tabs` opened and left out of sight between two readings added. */
export function hiddenTabCost(
    shown: MemorySample,
    visited: MemorySample,
    tabs: number,
): Omit<RunningCost, 'idleCpuPercent'> {
    return {
        hiddenTabDomNodes: Math.round((visited.domNodes - shown.domNodes) / tabs),
        hiddenTabMb: tenth(((visited.byType['Tab'] ?? 0) - (shown.byType['Tab'] ?? 0)) / tabs),
    };
}

/** What costs more than its ceiling, in words. Nothing where no ceiling was ever measured. */
export function overBudget(cost: RunningCost, budget: RunningCost | undefined): string[] {
    if (budget === undefined) {
        return [];
    }

    return (Object.keys(NAMES) as (keyof RunningCost)[])
        .filter((each) => cost[each] > budget[each])
        .map((each) => `${NAMES[each]}: ${String(cost[each])} over ${String(budget[each])}`);
}
