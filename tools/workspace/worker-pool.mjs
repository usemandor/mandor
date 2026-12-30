/**
 * A ceiling on how many asynchronous jobs run at once.
 *
 * `runPool(jobs, size)` starts `size` jobs, and each one that ends makes room for the next, until
 * none is left. It answers once every job has ended, with one entry for each in the order the jobs
 * came, not the order they ended in: `{ status: 'fulfilled', value }` or
 * `{ status: 'rejected', reason }`. A job that fails does not stop the others, so a run reports
 * every problem it finds; `valuesOf` is for the caller that would rather throw the first, and
 * `poolSize` is how many a machine can hold when each job can grow to a given memory. `runWithin`
 * is for jobs that differ in that: it starts the next one the memory left still holds.
 */

import { totalmem } from 'node:os';

async function settle(job) {
    try {
        return { status: 'fulfilled', value: await job() };
    } catch (reason) {
        return { status: 'rejected', reason };
    }
}

/**
 * @template T
 * @param {readonly (() => Promise<T> | T)[]} jobs
 * @param {number} size how many run at once, at least one
 * @returns {Promise<PromiseSettledResult<T>[]>}
 */
export async function runPool(jobs, size) {
    if (!Number.isInteger(size) || size < 1) {
        throw new RangeError(`a pool runs one job at least at a time, not ${String(size)}`);
    }

    const settled = new Array(jobs.length);
    let next = 0;

    async function work() {
        while (next < jobs.length) {
            const index = next;

            next += 1;
            settled[index] = await settle(jobs[index]);
        }
    }

    await Promise.all(Array.from({ length: Math.min(size, jobs.length) }, work));

    return settled;
}

/** The first job waiting that may start: any when none runs, so one too big still has its turn. */
function fitting(waiting, { running, held }, { size, budget }) {
    if (running === size) {
        return -1;
    }

    return waiting.findIndex((job) => running === 0 || held + job.bytes <= budget);
}

/**
 * Runs jobs of different sizes, as many at once as `size` allows and as `budget` holds, the
 * biggest that fits first. Answers as `runPool` does, in the order the jobs came.
 *
 * @template T
 * @param {readonly { bytes: number, run: () => Promise<T> | T }[]} jobs
 * @param {{ size: number, budget: number }} limits how many at once, and the memory they share
 * @returns {Promise<PromiseSettledResult<T>[]>}
 */
export async function runWithin(jobs, limits) {
    if (!Number.isInteger(limits.size) || limits.size < 1) {
        throw new RangeError(`a pool runs one job at least at a time, not ${String(limits.size)}`);
    }

    const settled = new Array(jobs.length);
    const waiting = jobs
        .map(({ bytes, run }, index) => ({ bytes, run, index }))
        .sort((a, b) => b.bytes - a.bytes);
    const now = { running: 0, held: 0 };
    const under = new Set();

    async function turn(job) {
        now.running += 1;
        now.held += job.bytes;
        settled[job.index] = await settle(job.run);
        now.running -= 1;
        now.held -= job.bytes;
    }

    while (waiting.length > 0 || under.size > 0) {
        const at = fitting(waiting, now, limits);

        if (at < 0) {
            await Promise.race(under);
            continue;
        }

        const started = turn(waiting.splice(at, 1)[0]).finally(() => under.delete(started));

        under.add(started);
    }

    return settled;
}

/**
 * What the jobs answered, in order, or the reason of the first one that failed.
 *
 * @template T
 * @param {readonly PromiseSettledResult<T>[]} results
 * @returns {T[]}
 */
export function valuesOf(results) {
    return results.map((result) => {
        if (result.status === 'rejected') {
            throw result.reason;
        }

        return result.value;
    });
}

/**
 * How many jobs may run at once when each can grow to `each` bytes: as many as there are cores
 * and as the memory holds, and one at least.
 *
 * @param {{ cores: number, memory: number, each: number }} machine
 * @returns {number}
 */
export function poolSize({ cores, memory, each }) {
    return Math.max(1, Math.min(cores, Math.floor(memory / each)));
}

/** The memory the process may use: the machine's, or the container's when one limits it. */
export function usableMemory() {
    return Math.min(totalmem(), process.constrainedMemory() || Infinity);
}

/**
 * What a test project whose workers each grow to `each` bytes sets for itself: nothing where the
 * memory holds one per core, and fewer workers where it does not. A project with a number of its
 * own runs in a group of its own, after the ones that use every core.
 *
 * @param {{ cores: number, memory: number, each: number }} machine
 * @returns {{ maxWorkers?: number, sequence?: { groupOrder: number } }}
 */
export function workerLimit(machine) {
    const workers = poolSize(machine);

    return workers < machine.cores ? { maxWorkers: workers, sequence: { groupOrder: 1 } } : {};
}
