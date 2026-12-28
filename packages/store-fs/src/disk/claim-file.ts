import { rm } from 'node:fs/promises';
import { setTimeout as pause } from 'node:timers/promises';

import { ageOf, type ClaimLimits, lookAt, newWatch, type Watch } from './claim-look.js';
import { newOwner, writeOwner } from './claim-owner.js';
import { heldClaim, passOver, type Release } from './held-claim.js';

const WAIT_MS = 20;

/** Longer than a waiter sleeps between two tries, so one that is waiting gets in. */
const YIELD_MS = 3 * WAIT_MS;

/** The note of a waiter older than this was left by one that is gone. */
const WANTED_FRESH_MS = 200;

/**
 * Far past what a live holder goes without renewing (a large import plans for seconds, a loaded
 * machine stalls a few more), and only waited out when the pid of one that died is another's now.
 */
const KEPT_AFTER_MS = 60_000;

/** What says the claim is taken; Windows says the second of a claim that is being dropped. */
const TAKEN = new Set<unknown>(['EEXIST', 'EPERM']);

export type ClaimTerms = {
    deadAfter: number;
    keptAfter?: number;
    /** Tries with no live claim in sight before the refusal of the disk is taken for the answer. */
    unseenTries: number;
};

/** One wait for a claim: its files, what it writes in them and what it has seen of them. */
type Waiting = {
    lock: string;
    mine: string;
    limits: ClaimLimits;
    claim: Watch;
    guard: Watch;
};

/**
 * Takes the claim `lock`, a file only one process can make, waiting for as long as another holds
 * it, and renews it until it is let go. One that waits says so beside it, so a holder that asks
 * again at once lets it in first. Throws what the disk says when it will not hold a claim.
 */
export async function claimFile(lock: string, terms: ClaimTerms): Promise<Release> {
    const { deadAfter, keptAfter = KEPT_AFTER_MS, unseenTries } = terms;
    const owner = newOwner();
    const waiting: Waiting = {
        lock,
        mine: JSON.stringify(owner),
        limits: { deadAfter, keptAfter },
        claim: newWatch(),
        guard: newWatch(),
    };

    await yieldTo(`${lock}.wanted`);
    await waitFor(waiting, unseenTries);

    return heldClaim(lock, owner, deadAfter / 4);
}

async function yieldTo(wanted: string): Promise<void> {
    const age = await ageOf(wanted);

    if (age !== null && Math.abs(age) < WANTED_FRESH_MS) {
        await pause(YIELD_MS);
    }
}

async function waitFor(waiting: Waiting, unseenTries: number): Promise<void> {
    const wanted = `${waiting.lock}.wanted`;
    let unseen = unseenTries;
    let waited = false;
    let refused = await refusalOf(waiting.lock, waiting.mine);

    while (refused !== null) {
        const seen = TAKEN.has(refused.code) && (await heldBySomebody(waiting));

        if (!TAKEN.has(refused.code) || (!seen && unseen === 0)) {
            throw refused;
        }

        if (seen) {
            waited = true;
            // Written again, the note is fresh again.
            await writeOwner(wanted, '.', 'w').catch(passOver);
        }

        unseen = seen ? unseenTries : unseen - 1;
        await pause(WAIT_MS);
        refused = await refusalOf(waiting.lock, waiting.mine);
    }

    if (waited) {
        await rm(wanted, { force: true }).catch(passOver);
    }
}

/** Whether somebody is seen to hold the claim, or to be taking a dead one over. */
async function heldBySomebody(waiting: Waiting): Promise<boolean> {
    const found = await lookAt(waiting.lock, waiting.claim, waiting.limits);

    if (found === 'dead') {
        return takeOver(waiting);
    }

    return found === 'held';
}

/**
 * Removes a dead claim, one taker at a time: of two that saw it dead, the second would otherwise
 * remove the claim the first one then makes. False when nobody is seen at it.
 */
async function takeOver({ lock, mine, limits, claim, guard }: Waiting): Promise<boolean> {
    const taking = `${lock}.taking`;
    const refused = await refusalOf(taking, mine);

    if (refused === null) {
        try {
            await removeDead(lock, claim, limits);
        } finally {
            await rm(taking, { force: true });
        }

        return true;
    }

    if (!TAKEN.has(refused.code)) {
        throw refused;
    }

    // A taker that died at it leaves its guard, which is dead as a claim is.
    return (await removeDead(taking, guard, limits)) !== 'gone';
}

async function removeDead(
    file: string,
    watch: Watch,
    limits: ClaimLimits,
): Promise<'gone' | 'held' | 'dead'> {
    const found = await lookAt(file, watch, limits);

    if (found === 'dead') {
        await rm(file, { force: true });
    }

    return found;
}

/** Makes the file of a claim; answers what the disk said when it would not. */
async function refusalOf(file: string, mine: string): Promise<NodeJS.ErrnoException | null> {
    try {
        await writeOwner(file, mine, 'wx');

        return null;
    } catch (error) {
        // What the disk refuses carries a code.
        return error as NodeJS.ErrnoException;
    }
}
