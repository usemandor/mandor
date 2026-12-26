import { afterEach, describe, expect, it, vi } from 'vitest';

import type { MemorySample } from './process-memory.js';
import { cpuPercentAtRest, hiddenTabCost, overBudget, type TimedApp } from './running-cost.js';

type Metrics = ReturnType<
    Parameters<Parameters<TimedApp['evaluate']>[0]>[0]['app']['getAppMetrics']
>;

const CEILINGS = { hiddenTabDomNodes: 40, hiddenTabMb: 1.5, idleCpuPercent: 10 };

/** An app whose processes answer one reading after the other, run inside its main. */
function appReading(...readings: Metrics[]): TimedApp {
    return {
        evaluate: (run) =>
            Promise.resolve(run({ app: { getAppMetrics: () => readings.shift() ?? [] } })),
    };
}

function sample(domNodes: number, tabMb: number): MemorySample {
    return {
        byType: { Tab: tabMb },
        documents: 1,
        domNodes,
        heapUsedMb: 30,
        listeners: 100,
        mainHeapUsedMb: 10,
        workingSetMb: 400,
    };
}

afterEach(() => {
    vi.useRealTimers();
});

describe('what a window with work open costs the machine', () => {
    it('adds up the processor every process took while the window rested', async () => {
        vi.useFakeTimers();

        const app = appReading(
            [{ cpu: { cumulativeCPUUsage: 1 }, pid: 1 }],
            [
                { cpu: { cumulativeCPUUsage: 1.5 }, pid: 1 },
                { cpu: { cumulativeCPUUsage: 0.2 }, pid: 2 },
            ],
        );
        const measured = cpuPercentAtRest(app, () => {
            vi.advanceTimersByTime(10_000);

            return Promise.resolve();
        });

        await expect(measured).resolves.toBe(7);
    });

    it('watches a window for ten seconds when told no other wait', async () => {
        vi.useFakeTimers();

        const measured = cpuPercentAtRest(appReading([], []));

        await vi.advanceTimersByTimeAsync(10_000);

        await expect(measured).resolves.toBe(0);
    });

    it('shares what the window grew by among the tabs left out of sight', () => {
        expect(hiddenTabCost(sample(1000, 150), sample(1320, 166), 16)).toEqual({
            hiddenTabDomNodes: 20,
            hiddenTabMb: 1,
        });
    });

    it('names what costs more than its ceiling, and nothing where there is none', () => {
        const cost = { hiddenTabDomNodes: 220, hiddenTabMb: 1.5, idleCpuPercent: 12 };

        expect(overBudget(cost, CEILINGS)).toEqual([
            'DOM nodes of a hidden tab: 220 over 40',
            'processor at rest (%): 12 over 10',
        ]);
        expect(overBudget(cost, undefined)).toEqual([]);
    });
});
