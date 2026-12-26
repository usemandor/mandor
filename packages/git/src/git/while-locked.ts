import { setTimeout } from 'node:timers/promises';

/** What git prints when another process holds the index: nothing was done, so it can be asked again. */
const LOCKED = 'index.lock';

/**
 * How long each new try waits, give or take a half: the app, the command line and an agent commit
 * in the same repo, and each holds the index for a moment. A lock that outlasts them all is one
 * left behind, and is told as the refusal it is.
 */
const WAITS_MS = [25, 50, 100, 200, 400, 800];

/** Runs `call`, and runs it again while another writer of the repo holds its index. */
export async function whileLocked<T>(
    call: () => Promise<T>,
    waits: readonly number[] = WAITS_MS,
): Promise<T> {
    const [wait, ...rest] = waits;

    try {
        return await call();
    } catch (error) {
        if (wait === undefined || !String(error).includes(LOCKED)) {
            throw error;
        }

        // Apart from each other: two that met on the lock would otherwise meet again.
        await setTimeout(wait * (0.5 + Math.random()));

        return whileLocked(call, rest);
    }
}
