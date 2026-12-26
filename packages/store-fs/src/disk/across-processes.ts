import { open, rm, stat, utimes } from 'node:fs/promises';
import { setTimeout as pause } from 'node:timers/promises';

import { inTurn } from './in-turn.js';

/** A claim nobody has renewed for this long was left by a process that died holding it. */
const DEAD_AFTER_MS = 10_000;

const WAIT_MS = 20;

/** Tries with no claim in sight before the refusal of the disk is taken for the answer. */
const UNSEEN_TRIES = 250;

/** What says the claim is taken; Windows says the second of a claim that is being dropped. */
const TAKEN = new Set<unknown>(['EEXIST', 'EPERM']);

/**
 * `inTurn` across processes: runs `work` while no other work, of this process or of another,
 * runs for the same path. The app and the command line both read a file whole and write it back.
 * The claim is a file beside the one it covers, renewed for as long as the work goes on, so
 * another process waits out a slow one and takes over from a dead one.
 */
export function inTurnAcrossProcesses<T>(
    path: string,
    work: () => Promise<T>,
    deadAfter = DEAD_AFTER_MS,
): Promise<T> {
    return inTurn(path, () => claimedFor(`${path}.lock`, work, deadAfter));
}

/** Runs `work` while the claim of this process stands. */
async function claimedFor<T>(lock: string, work: () => Promise<T>, deadAfter: number): Promise<T> {
    await claim(lock, deadAfter, UNSEEN_TRIES);

    const renewing = setInterval(() => {
        const now = new Date();

        void utimes(lock, now, now).catch(() => undefined);
    }, deadAfter / 4);

    try {
        return await work();
    } finally {
        clearInterval(renewing);
        await rm(lock, { force: true });
    }
}

async function claim(lock: string, deadAfter: number, unseen: number): Promise<void> {
    try {
        const claimed = await open(lock, 'wx');

        await claimed.close();
    } catch (error) {
        const age = await ageOf(lock);

        if (!TAKEN.has(codeOf(error)) || (age === null && unseen === 0)) {
            throw error;
        }

        if (age !== null && age > deadAfter) {
            await rm(lock, { force: true });
        }

        await pause(WAIT_MS);
        await claim(lock, deadAfter, age === null ? unseen - 1 : UNSEEN_TRIES);
    }
}

function codeOf(error: unknown): unknown {
    return error instanceof Error && 'code' in error ? error.code : undefined;
}

/** How long ago the claim was last renewed; null while there is none to see. */
async function ageOf(lock: string): Promise<number | null> {
    const found = await stat(lock).catch(() => null);

    return found === null ? null : Date.now() - found.mtimeMs;
}
