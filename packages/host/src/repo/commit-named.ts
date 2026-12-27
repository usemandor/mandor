import { commitMessage, commitPaths, refusedPaths, type RepoChange } from '@mandor/git';

import { announceCommitted } from './commit-events.js';

/** How a commit is named: what was done, or a name worked out from the paths that end up in it. */
export type CommitName = RepoChange | ((paths: readonly string[]) => RepoChange);

/** Commits `paths` under its name, in the turn of the repo the caller holds. */
export async function commitNamed(
    root: string,
    paths: readonly string[],
    change: CommitName,
): Promise<void> {
    const named = typeof change === 'function' ? change(paths) : change;

    if (await commitPaths(root, [...paths], commitMessage(named))) {
        announceCommitted(root);
    }
}

/**
 * After git refused a commit of `paths`: a file it will not take keeps none of the others out of
 * the history. Answers what is left to try again, which is all of them when it takes none.
 */
export async function commitTaken(
    root: string,
    paths: readonly string[],
    change: CommitName,
): Promise<readonly string[]> {
    try {
        const refused = new Set(await refusedPaths(root, paths));
        const taken = paths.filter((path) => !refused.has(path));

        if (refused.size === 0 || taken.length === 0) {
            return paths;
        }

        await commitNamed(root, taken, change);

        return paths.filter((path) => refused.has(path));
    } catch {
        return paths;
    }
}
