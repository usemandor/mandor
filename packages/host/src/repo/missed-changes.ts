import { touchedSince, headCommit, status } from '@mandor/git';
import type { ChangedEntity } from '@mandor/schema';
import { inTurn, isWriteTemporary } from '@mandor/store-fs';

import { notedOnDisk, notedPaths } from './known-texts.js';
import { isLanded } from './landed-folders.js';
import { isForeign, takeForeign } from './outside-changes.js';
import type { SecretsHome } from './outside-secrets.js';

/**
 * Every path something may have been missed at: what the history moved since `since`, what the
 * tree holds that no commit does, and what main noted, in case it went back to how it was.
 */
async function pathsToLookAt(root: string, since: string | null): Promise<Set<string>> {
    const committed = await touchedSince(root, since);
    const { staged, unstaged, untracked } = await status(root);

    return new Set([...committed, ...staged, ...unstaged, ...untracked, ...notedPaths(root)]);
}

/**
 * Whether a path holds something main has not noted. One git names and main never noted is news
 * even when it is gone: its removal is what was missed.
 */
async function isMissed(root: string, path: string): Promise<boolean> {
    if (notedOnDisk(root, path) === undefined && !isLanded(root, path)) {
        return !isWriteTemporary(path);
    }

    return isForeign(root, path);
}

async function missedSince(root: string, since: string | null): Promise<string[]> {
    const missed: string[] = [];

    for (const path of await pathsToLookAt(root, since)) {
        if (await isMissed(root, path)) {
            missed.push(path);
        }
    }

    return missed;
}

/**
 * Looks at the whole repo for what a watch that lost events did not say, and takes it as the
 * batches of the watcher are taken: somebody else's edits wait for their calm on the way to the
 * history, and the window is told. Each look starts at the commit the one before ended on, the
 * first at the one the repo opens on, so what another writer committed itself is told too.
 */
export function missedChangesOf(
    root: string,
    push: (entities: ChangedEntity[]) => void,
    home: SecretsHome,
): () => Promise<void> {
    let seenAt = inTurn(root, () => headCommit(root));

    return () =>
        inTurn(root, async () => {
            const since = await seenAt;
            const head = await headCommit(root);

            await takeForeign(root, await missedSince(root, since), push, home);
            seenAt = Promise.resolve(head);
        });
}
