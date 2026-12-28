import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

import { claimFile } from '../disk/claim-file.js';
import type { Release } from '../disk/held-claim.js';
import { inTurn, type TurnWait } from '../disk/in-turn.js';
import { mandorDir } from './repo-path.js';

/** How long the claim of a holder nobody can ask after goes unrenewed before it is taken. */
const DEAD_AFTER_MS = 5_000;

/** A disk that will not hold the claim is not waited on for long: nobody can see one there. */
const UNSEEN_TRIES = 25;

const WRITE_CLAIM = 'write.lock';

/** The claims a disk refused: asked again each time, and not waited on. */
const refused = new Set<string>();

/**
 * The turn of a repo, shared with every process that writes in it: the app, the command line and
 * the servers of agents. It is the turn of `inTurn` by the root, so whatever in this process
 * asks for the root still waits, and on top a claim in the private folder, which no sync carries
 * and no watcher hears, so another process waits too. What reads a file and writes it back, or
 * checks before it moves one, goes here. A disk that will not hold the claim is written without
 * it: nothing of a person waits on it.
 */
export function inRepoTurn<T>(root: string, work: () => Promise<T>, wait?: TurnWait): Promise<T> {
    return inTurn(
        root,
        async () => {
            const release = await claimRepo(root);

            try {
                return await work();
            } finally {
                await release();
            }
        },
        wait,
    );
}

async function claimRepo(root: string): Promise<Release> {
    const folder = mandorDir(root);
    const lock = join(folder, WRITE_CLAIM);
    const unseenTries = refused.has(lock) ? 0 : UNSEEN_TRIES;

    // Only inside a repo that is there: one taken away is not made again.
    await mkdir(folder).catch(() => undefined);

    try {
        const release = await claimFile(lock, { deadAfter: DEAD_AFTER_MS, unseenTries });

        refused.delete(lock);

        return release;
    } catch {
        refused.add(lock);

        return unclaimed;
    }
}

function unclaimed(): Promise<void> {
    return Promise.resolve();
}
