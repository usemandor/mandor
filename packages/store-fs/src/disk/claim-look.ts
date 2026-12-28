import { stat } from 'node:fs/promises';

import { type ClaimOwner, ownerOf, thisHost } from './claim-owner.js';
import { isRunning } from './is-running.js';

/** The most one look adds to what was watched: a waiter that slept saw nothing meanwhile. */
const STEP_MS = 100;

export type ClaimLimits = {
    /** A claim nobody has renewed for this long was left by a process that died holding it. */
    deadAfter: number;
    /** The same for a holder seen to run: it may only be blocked, or its pid be another's now. */
    keptAfter: number;
};

/** What one waiter has seen of a claim: the last write, and for how long it saw no newer one. */
export type Watch = { written: number; looked: number; quiet: number };

export function newWatch(): Watch {
    return { written: 0, looked: 0, quiet: 0 };
}

/** How long ago a file was written; negative when it was dated ahead, null while there is none. */
export async function ageOf(file: string): Promise<number | null> {
    const found = await stat(file).catch(() => null);

    return found === null ? null : Date.now() - found.mtimeMs;
}

/**
 * Looks at a claim: `gone`, `held`, or `dead` when it may be taken over. A holder of this machine
 * that no longer runs is dead at once. The others age out: by their date, and also by how long
 * this waiter saw them unrenewed, which no clock dated ahead or running apart can stretch.
 */
export async function lookAt(
    file: string,
    watch: Watch,
    limits: ClaimLimits,
): Promise<'gone' | 'held' | 'dead'> {
    const found = await stat(file).catch(() => null);

    if (found === null) {
        return 'gone';
    }

    watched(watch, found.mtimeMs);

    const owner = await ownerOf(file);
    const age = Date.now() - found.mtimeMs;

    return isDead(owner, age, watch.quiet, limits) ? 'dead' : 'held';
}

function watched(watch: Watch, written: number): void {
    const now = performance.now();

    watch.quiet =
        written === watch.written ? watch.quiet + Math.min(now - watch.looked, STEP_MS) : 0;
    watch.written = written;
    watch.looked = now;
}

function isDead(
    owner: ClaimOwner | 'gone' | null,
    age: number,
    quiet: number,
    { deadAfter, keptAfter }: ClaimLimits,
): boolean {
    if (owner === 'gone' || owner?.host !== thisHost()) {
        return age > deadAfter || quiet > deadAfter;
    }

    if (!isRunning(owner.pid)) {
        return true;
    }

    // Old by its date is not enough: a machine that wakes finds every claim old, and a holder that
    // runs renews well within `deadAfter` once it does.
    return quiet > keptAfter || (age > keptAfter && quiet > deadAfter);
}
