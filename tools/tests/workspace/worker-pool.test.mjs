import { totalmem } from 'node:os';

import { describe, expect, it } from 'vitest';

import {
    poolSize,
    runPool,
    runWithin,
    usableMemory,
    valuesOf,
    workerLimit,
} from '../../workspace/worker-pool.mjs';

/** A job the test ends when it says so, and that says when it began. */
function gatedJobs(count, running) {
    const gates = Array.from({ length: count }, () => Promise.withResolvers());
    const started = Array.from({ length: count }, () => Promise.withResolvers());
    const jobs = gates.map((gate, index) => async () => {
        running.now += 1;
        running.peak = Math.max(running.peak, running.now);
        started[index].resolve();
        await gate.promise;
        running.now -= 1;

        return index;
    });

    return { gates, started, jobs };
}

describe('the pool of asynchronous jobs (runPool)', () => {
    /** The first job to be asked for is not the first to end, and the answers keep the asking. */
    it('answers in the order the jobs came, whichever ended first', async () => {
        const { gates, started, jobs } = gatedJobs(3, { now: 0, peak: 0 });
        const pool = runPool(jobs, 3);

        await Promise.all(started.map((entry) => entry.promise));
        gates[2].resolve();
        gates[0].resolve();
        gates[1].resolve();

        expect(await pool).toEqual([
            { status: 'fulfilled', value: 0 },
            { status: 'fulfilled', value: 1 },
            { status: 'fulfilled', value: 2 },
        ]);
    });

    /** Two at a time out of five: the third waits for one of the first two to end. */
    it('never runs more jobs at once than the size says, and fills it', async () => {
        const running = { now: 0, peak: 0 };
        const { gates, started, jobs } = gatedJobs(5, running);
        const pool = runPool(jobs, 2);

        await Promise.all([started[0].promise, started[1].promise]);
        expect(running.now).toBe(2);

        gates[0].resolve();
        await started[2].promise;
        expect(running.now).toBe(2);

        for (const gate of gates) {
            gate.resolve();
        }

        expect(valuesOf(await pool)).toEqual([0, 1, 2, 3, 4]);
        expect(running).toEqual({ now: 0, peak: 2 });
    });

    /** A failed typecheck of one project says nothing of the rest, and the run lists them all. */
    it('lets the jobs after a failed one run, and reports the failure where it came', async () => {
        const failure = new Error('this one fails');
        const results = await runPool(
            [
                () => Promise.resolve('first'),
                () => Promise.reject(failure),
                () => 'third',
                () => Promise.resolve('fourth'),
            ],
            1,
        );

        expect(results).toEqual([
            { status: 'fulfilled', value: 'first' },
            { status: 'rejected', reason: failure },
            { status: 'fulfilled', value: 'third' },
            { status: 'fulfilled', value: 'fourth' },
        ]);
        expect(() => valuesOf(results)).toThrow(failure);
    });

    it('answers nothing for no jobs, and a size above the jobs starts only the jobs', async () => {
        expect(await runPool([], 4)).toEqual([]);
        expect(valuesOf(await runPool([() => 1, () => 2], 8))).toEqual([1, 2]);
    });

    it.each([0, -1, 1.5, Number.NaN])('refuses a pool of size %s', async (size) => {
        await expect(runPool([() => 1], size)).rejects.toThrow(RangeError);
    });
});

describe('jobs of different sizes within the memory (runWithin)', () => {
    /** Each job notes what runs beside it as it starts, then yields so the others can start. */
    function sized(sizes, started) {
        const now = new Set();

        return sizes.map((bytes, index) => ({
            bytes,
            run: async () => {
                now.add(index);
                started.push([...now].toSorted((a, b) => a - b));
                await Promise.resolve();
                now.delete(index);

                return index;
            },
        }));
    }

    it('starts the biggest first and beside it only what the memory left holds', async () => {
        const started = [];
        const results = await runWithin(sized([1, 3, 1, 3], started), { size: 4, budget: 4 });

        expect(valuesOf(results)).toEqual([0, 1, 2, 3]);
        expect(started.slice(0, 2)).toEqual([[1], [0, 1]]);
        expect(Math.max(...started.map((beside) => beside.length))).toBe(2);
    });

    it('runs no more at once than the size, however small they are', async () => {
        const started = [];

        await runWithin(sized([1, 1, 1, 1, 1], started), { size: 2, budget: 100 });

        expect(Math.max(...started.map((beside) => beside.length))).toBe(2);
    });

    it('gives a job bigger than the memory its turn, alone', async () => {
        const started = [];
        const results = await runWithin(sized([9, 1], started), { size: 2, budget: 4 });

        expect(valuesOf(results)).toEqual([0, 1]);
        expect(started).toEqual([[0], [1]]);
    });

    it('keeps the others going when one fails, and refuses a size there is no pool of', async () => {
        const jobs = [
            { bytes: 1, run: () => Promise.reject(new Error('broken')) },
            { bytes: 1, run: () => 'kept' },
        ];
        const results = await runWithin(jobs, { size: 1, budget: 1 });

        expect(results.map((result) => result.status)).toEqual(['rejected', 'fulfilled']);
        await expect(runWithin([], { size: 0, budget: 1 })).rejects.toThrow(RangeError);
    });
});

describe('how many jobs a machine holds (poolSize)', () => {
    const GIB = 1024 ** 3;

    /** A hosted runner of four cores and sixteen gigabytes holds a typed ESLint of four on each core. */
    it.each([
        [{ cores: 4, memory: 16 * GIB, each: 4 * GIB }, 4],
        [{ cores: 4, memory: 15.6 * GIB, each: 4 * GIB }, 3],
        [{ cores: 16, memory: 16 * GIB, each: 4 * GIB }, 4],
        [{ cores: 2, memory: 6 * GIB, each: 4 * GIB }, 1],
    ])('takes the cores or the memory, whichever holds fewer: %j', (machine, size) => {
        expect(poolSize(machine)).toBe(size);
    });

    it('runs one job at least, on a machine that holds less than one', () => {
        expect(poolSize({ cores: 1, memory: GIB, each: 4 * GIB })).toBe(1);
    });
});

describe('the workers of a test project that holds much memory (workerLimit)', () => {
    const GIB = 1024 ** 3;

    it.each([
        [{ cores: 6, memory: 6 * GIB, each: 1.25 * GIB }, 4],
        [{ cores: 6, memory: 4 * GIB, each: 1.25 * GIB }, 3],
        [{ cores: 2, memory: GIB, each: 1.25 * GIB }, 1],
    ])('takes fewer than the cores, in a group of its own: %j', (machine, maxWorkers) => {
        expect(workerLimit(machine)).toEqual({ maxWorkers, sequence: { groupOrder: 1 } });
    });

    it('sets nothing where the memory holds a worker for each core', () => {
        expect(workerLimit({ cores: 4, memory: 16 * GIB, each: 1.25 * GIB })).toEqual({});
    });

    it('reads a memory the machine has', () => {
        expect(usableMemory()).toBeGreaterThan(0);
        expect(usableMemory()).toBeLessThanOrEqual(totalmem());
    });
});
