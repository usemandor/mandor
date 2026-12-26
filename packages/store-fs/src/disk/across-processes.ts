import { open, rm, stat } from 'node:fs/promises';
import { setTimeout as pause } from 'node:timers/promises';

/** A lock this old was left by a process that died holding it: the work it covers takes far less. */
const DEAD_AFTER_MS = 10_000;

const WAIT_MS = 20;

/** What says the claim is taken; Windows says the second of a claim that is being dropped. */
const TAKEN = new Set<unknown>(['EEXIST', 'EPERM']);

/** Enough tries to outlast a dead lock; past them the refusal of the disk is the answer. */
const TRIES = (DEAD_AFTER_MS / WAIT_MS) * 2;

/**
 * Runs `work` while no other process runs work for the same file: the app and the command line
 * both read a file whole and write it back, and `inTurn` only orders the work of one of them.
 * The claim is a file beside the one it covers.
 */
export async function acrossProcesses<T>(path: string, work: () => Promise<T>): Promise<T> {
    const lock = `${path}.lock`;

    await claim(lock, TRIES);

    try {
        return await work();
    } finally {
        await rm(lock, { force: true });
    }
}

async function claim(lock: string, tries: number): Promise<void> {
    try {
        const claimed = await open(lock, 'wx');

        await claimed.close();
    } catch (error) {
        if (tries === 0 || !TAKEN.has(codeOf(error))) {
            throw error;
        }

        await dropIfDead(lock);
        await pause(WAIT_MS);
        await claim(lock, tries - 1);
    }
}

function codeOf(error: unknown): unknown {
    return error instanceof Error && 'code' in error ? error.code : undefined;
}

async function dropIfDead(lock: string): Promise<void> {
    const found = await stat(lock).catch(() => null);

    if (found !== null && Date.now() - found.mtimeMs > DEAD_AFTER_MS) {
        await rm(lock, { force: true });
    }
}
