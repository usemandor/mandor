import { headCommit } from './head-commit.js';

/** Whether the current branch has any commit: a clone of an empty remote has none yet. */
export async function hasCommits(root: string): Promise<boolean> {
    return (await headCommit(root)) !== null;
}
