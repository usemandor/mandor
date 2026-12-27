import { setTimeout } from 'node:timers/promises';

/**
 * What git prints when another writer is in the way: it holds the index, or it committed between
 * the moment this call read the branch and the moment it moved it. Nothing was done either way, so
 * it can be asked again.
 */
const IN_THE_WAY = /index\.lock|cannot lock ref 'HEAD'/u;

/**
 * How long each new try waits, give or take a half: the app, the command line and an agent commit
 * in the same repo, and each holds the index for a moment.
 */
const WAITS_MS = [25, 50, 100, 200, 400, 800];

/**
 * Runs `call`, and runs it again while another writer of the repo is in its way. A lock that
 * outlasts every wait is one left behind: `release` takes it away if it is dead and says so, and
 * the call is made once more. Alive, or with nobody to release it, the refusal is told as it is.
 */
export async function whileLocked<T>(
    call: () => Promise<T>,
    release: () => Promise<boolean>,
    waits: readonly number[] = WAITS_MS,
): Promise<T> {
    const [wait, ...rest] = waits;

    try {
        return await call();
    } catch (error) {
        if (!IN_THE_WAY.test(String(error))) {
            throw error;
        }

        if (wait === undefined) {
            return afterRelease(call, release, error);
        }

        // Apart from each other: two that met on the lock would otherwise meet again.
        await setTimeout(wait * (0.5 + Math.random()));

        return whileLocked(call, release, rest);
    }
}

async function afterRelease<T>(
    call: () => Promise<T>,
    release: () => Promise<boolean>,
    refusal: unknown,
): Promise<T> {
    if (!(await release())) {
        throw refusal;
    }

    return call();
}
