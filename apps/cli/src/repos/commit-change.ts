import { commitMessage, commitPaths, type RepoChange } from '@mandor/git';

import type { KnownRepo } from './known-repos.js';
import { refusalOf } from './refusal-of.js';

/**
 * Whether a change went to the history of its origin, why not when git refused, and whether it
 * waits for the batch it is part of to end.
 */
export type CommitOutcome = {
    committed: boolean;
    error?: string | undefined;
    pending?: true | undefined;
};

/**
 * Saves a change the CLI wrote in an origin of the app in its history, as one commit, under the
 * words the app gives the same change: a change left pending would hold its sync back until
 * something saved it. Only `paths` go, spelled from the root of the repo: whatever else the tree
 * holds stays as it was. It never sends anything: the app does, with the access it keeps. A
 * folder handed with `--repo` is left to whoever runs the CLI. A refusal is told, and the files
 * stay written: the likeliest is the app open and saving at that moment, and the app saves what
 * it sees changed outside it. A value typed into a secret is never committed: its file stays
 * pending, and the app takes the value out before it saves it.
 */
export async function commitChange(
    repo: KnownRepo,
    paths: readonly string[],
    change: RepoChange,
): Promise<CommitOutcome> {
    if (!repo.commits) {
        return { committed: false };
    }

    try {
        const committed = await commitPaths(repo.root, [...paths], commitMessage(change));

        return { committed };
    } catch (error) {
        return { committed: false, error: refusalOf(error) };
    }
}
