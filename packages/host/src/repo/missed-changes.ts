import { touchedSince, headCommit, status } from '@mandor/git';
import type { ChangedEntity } from '@mandor/schema';
import { distrustListed, isWriteTemporary, inRepoTurn } from '@mandor/store-fs';
import { join } from 'node:path';

import { isForeign } from './foreign-paths.js';
import { notedOnDisk, notedPaths } from './known-texts.js';
import { isLanded } from './landed-folders.js';
import { takeForeign } from './outside-changes.js';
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
    if (isWriteTemporary(path)) {
        return false;
    }

    const isNew = notedOnDisk(root, path) === undefined && !isLanded(root, path);

    return isNew || isForeign(root, path);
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
 * first at `openedOn`, so what another writer committed itself is told too.
 */
export function missedChangesOf(
    root: string,
    push: (entities: ChangedEntity[]) => void,
    home: SecretsHome,
    openedOn: Promise<string | null>,
): () => Promise<void> {
    let seenAt = openedOn;

    return () =>
        inRepoTurn(root, async () => {
            const since = await seenAt;
            const head = await headCommit(root);

            const missed = await missedSince(root, since);

            // The window lists its tree again once told: none of these may come as it was.
            distrustListed(missed.map((path) => join(root, path)));
            await takeForeign(root, missed, push, home);
            seenAt = Promise.resolve(head);
        });
}
