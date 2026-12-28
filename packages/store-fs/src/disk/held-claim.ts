import { rm, utimes } from 'node:fs/promises';

import { type ClaimOwner, ownerOf, writeOwner } from './claim-owner.js';

/** Lets go of a claim. */
export type Release = () => Promise<void>;

/**
 * Keeps a claim just made: renews it until it is let go, and only while it still names this
 * holder. Whoever finds another in it lost its turn: it touches that claim no more, and says so
 * as a warning of the process, which the log of the app and the error output of the command keep.
 */
export function heldClaim(lock: string, mine: ClaimOwner, every: number): Release {
    // Let go of, or known to be lost: a renewal still on its way has nothing left to say.
    let over = false;
    const renewing = setInterval(() => {
        void renew(lock, mine).then((kept) => {
            if (!kept && !over) {
                over = true;
                clearInterval(renewing);
                tellLost(lock);
            }
        });
    }, every);

    return async () => {
        clearInterval(renewing);

        if (over) {
            return;
        }

        over = true;
        await letGo(lock, mine);
    };
}

/** Whether the claim is still this holder's; one that cannot be read right now is left as it is. */
async function renew(lock: string, mine: ClaimOwner): Promise<boolean> {
    const owner = await ownerOf(lock);

    if (owner === null) {
        return true;
    }

    if (!names(owner, mine)) {
        return false;
    }

    const now = new Date();

    await utimes(lock, now, now).catch(passOver);

    return true;
}

function names(owner: ClaimOwner | 'gone', mine: ClaimOwner): boolean {
    return owner !== 'gone' && owner.id === mine.id;
}

/** Removes the claim if it is this holder's. */
async function letGo(lock: string, mine: ClaimOwner): Promise<void> {
    const owner = await ownerOf(lock);

    if (owner === null) {
        return;
    }

    if (!names(owner, mine)) {
        tellLost(lock);

        return;
    }

    // The work is done by now: a claim that will not go is no failure of it.
    await rm(lock, { force: true, recursive: true, maxRetries: 5, retryDelay: 20 }).catch(() =>
        // Left naming nobody it ages out; naming a process that runs, it would be waited for.
        writeOwner(lock, '', 'w').catch(passOver),
    );
}

function tellLost(lock: string): void {
    process.emitWarning(
        `another process took the turn of ${lock} while this one was writing`,
        'LostTurnWarning',
    );
}

/** A renewal or a removal the disk refuses changes nothing: what is left ages out. */
export function passOver(): void {
    // Nothing is waiting on it.
}
