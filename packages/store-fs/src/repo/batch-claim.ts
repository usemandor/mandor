import { mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';

import { claimFile } from '../disk/claim-file.js';
import { ageOf, lookAt, newWatch } from '../disk/claim-look.js';
import type { Release } from '../disk/held-claim.js';
import { readOwedWrites } from './owed-writes.js';
import { mandorDir } from './repo-path.js';

/** How long the claim of a batch whose holder nobody can ask after goes unrenewed. */
const DEAD_AFTER_MS = 5_000;

/** Past this the pid of the batch may be another's now: it is not waited for. */
const KEPT_AFTER_MS = 60_000;

function batchFile(root: string, batch: string): string {
    return join(mandorDir(root), `batch-${batch}.live`);
}

/**
 * Says, to every process that writes in the repo, that a batch is writing in it, until it is let
 * go. A disk that will not hold it is written without it: its writes may be saved in parts.
 */
export async function claimBatch(root: string, batch: string): Promise<Release> {
    // Only inside a repo that is there: one taken away is not made again.
    await mkdir(mandorDir(root)).catch(() => undefined);

    try {
        const terms = { deadAfter: DEAD_AFTER_MS, unseenTries: 0 };

        return await claimFile(batchFile(root, batch), terms);
    } catch {
        return () => Promise.resolve();
    }
}

/** Whether the process of a batch is still at it; what one that died left goes. */
export async function batchRuns(root: string, batch: string): Promise<boolean> {
    const file = batchFile(root, batch);
    const age = await ageOf(file);
    const limits = { deadAfter: DEAD_AFTER_MS, keptAfter: KEPT_AFTER_MS };

    if (age === null) {
        return false;
    }

    const found = await lookAt(file, newWatch(), limits);

    if (found === 'dead') {
        // Windows refuses it while another process takes the same one away.
        await rm(file, { force: true }).catch(() => undefined);
    }

    return found === 'held' && age < KEPT_AFTER_MS;
}

/** The ones of `paths` a batch that still runs wrote: they wait to be saved with the rest. */
export async function heldByBatches(root: string, paths: readonly string[]): Promise<string[]> {
    const held = new Set<string>();

    for (const { batch, files } of await readOwedWrites(root)) {
        if (batch !== undefined && (await batchRuns(root, batch))) {
            files.forEach(({ path }) => held.add(path));
        }
    }

    return paths.filter((path) => held.has(path));
}
