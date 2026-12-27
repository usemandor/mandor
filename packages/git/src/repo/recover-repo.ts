import { mkdir, stat } from 'node:fs/promises';
import { join } from 'node:path';

import { run } from '../git/run.js';
import { removeStaleLocks } from '../git/stale-locks.js';
import { ensureRule } from './ensure-rule.js';
import { PRIVATE_RULE } from './private-dir.js';

/** What putting a repo right did that its caller has to finish. */
export type RepoRecovered = {
    /** A merge was left open and is undone: what it asked of a person asked about nothing. */
    mergeAborted: boolean;
};

/**
 * Puts right what a crash, a killed git or a pulled change can leave in a repo, before anything
 * else runs in it. The private directory is excluded where no pull reaches: `.gitignore` is a
 * file of the repo, and a change of someone else can take its rule away. A lock left by a git
 * that died holding it goes: while it stays every commit and every fetch fails. A merge left
 * open is undone: while it is, git refuses every commit of a path and every new merge.
 */
export async function recoverRepo(root: string): Promise<RepoRecovered> {
    const gitDir = await run(['rev-parse', '--absolute-git-dir'], root);

    await mkdir(join(gitDir, 'info'), { recursive: true });
    await ensureRule(join(gitDir, 'info', 'exclude'), PRIVATE_RULE);
    await removeStaleLocks(gitDir);

    return { mergeAborted: await abortOpenMerge(root, gitDir) };
}

async function abortOpenMerge(root: string, gitDir: string): Promise<boolean> {
    const open = await stat(join(gitDir, 'MERGE_HEAD')).then(
        () => true,
        () => false,
    );

    if (open) {
        await run(['merge', '--abort'], root);
    }

    return open;
}
