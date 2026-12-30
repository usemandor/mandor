import { commitMessage, type RepoChange } from '@mandor/git';
import { claimBatch } from '@mandor/store-fs';

import { commitChange, type CommitOutcome } from './commit-change.js';
import type { KnownRepo } from './known-repos.js';
import { commitOwedWrites, oweWrite } from './owed-commits.js';
import { refusalOf } from './refusal-of.js';
import type { WriteBatch } from './write-batch.js';

/** A write of the CLI: where it lands, what it does and how its commit reads. */
export type CliWrite<T> = {
    /** Spelled from the root of the repo, as git spells them; only these go in the commit. */
    paths: readonly string[];
    change: (result: T) => RepoChange;
    work: () => Promise<T>;
};

/** Keeping account of what is owed never fails a write: the app saves what it finds pending. */
function unless(work: Promise<unknown>): Promise<unknown> {
    return work.catch(() => undefined);
}

/** A write of a batch is owed until the batch ends, so nothing is committed line by line. */
async function heldWrite<T>(
    { root }: KnownRepo,
    batch: WriteBatch,
    { paths, change, work }: CliWrite<T>,
): Promise<{ result: T; outcome: CommitOutcome }> {
    // What was owed before the batch touched the repo lands under its own words.
    if (!batch.roots.has(root)) {
        await unless(commitOwedWrites(root));
        batch.roots.set(root, await claimBatch(root, batch.id));
    }

    const result = await work();

    try {
        const owed = await oweWrite(root, commitMessage(change(result)), paths, batch.id);
        const outcome: CommitOutcome = owed
            ? { committed: false, pending: true }
            : { committed: false };

        return { result, outcome };
    } catch (error) {
        return { result, outcome: { committed: false, error: refusalOf(error) } };
    }
}

/**
 * Runs a write and saves it in one commit, or leaves it to the batch it is part of. What an
 * earlier write could not save lands first, and what this one cannot is kept for the next. Runs
 * in the turn of the repo.
 */
export async function savedWrite<T>(
    repo: KnownRepo,
    write: CliWrite<T>,
): Promise<{ result: T; outcome: CommitOutcome }> {
    const { paths, change, work } = write;

    if (!repo.commits) {
        return { result: await work(), outcome: { committed: false } };
    }

    if (repo.batch !== undefined) {
        return heldWrite(repo, repo.batch, write);
    }

    await unless(commitOwedWrites(repo.root));
    const result = await work();
    const said = change(result);
    const outcome = await commitChange(repo, paths, said);

    if (outcome.error !== undefined) {
        await unless(oweWrite(repo.root, commitMessage(said), paths));
    }

    return { result, outcome };
}
