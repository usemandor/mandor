import { claimFile } from './claim-file.js';
import { inTurn } from './in-turn.js';

/** How long the claim of a holder nobody can ask after goes unrenewed before it is taken. */
const DEAD_AFTER_MS = 10_000;

/** Tries with no live claim in sight before the refusal of the disk is taken for the answer. */
const UNSEEN_TRIES = 250;

/**
 * `inTurn` across processes: runs `work` while no other work, of this process or of another,
 * runs for the same path. The app and the command line both read a file whole and write it back.
 * The claim is a file beside the one it covers, naming its holder and renewed for as long as the
 * work goes on, so another process waits out a slow one and takes over from a dead one.
 */
export function inTurnAcrossProcesses<T>(
    path: string,
    work: () => Promise<T>,
    deadAfter = DEAD_AFTER_MS,
): Promise<T> {
    return inTurn(path, async () => {
        const release = await claimFile(`${path}.lock`, { deadAfter, unseenTries: UNSEEN_TRIES });

        try {
            return await work();
        } finally {
            await release();
        }
    });
}
