import type { RepoChange } from '@mandor/git';
import type { ChangedEntity } from '@mandor/schema';
import { type DiskChange, inTurn, isWriteTemporary, readTextOrNull } from '@mandor/store-fs';
import { join } from 'node:path';

import {
    cancelCommit,
    type CommitRequest,
    hasPendingCommit,
    scheduleCommit,
} from './commit-scheduler.js';
import { announceIfClashed } from './conflict-events.js';
import { entitiesOfPaths } from './entities-of-paths.js';
import { diskHolds, notedOnDisk } from './known-texts.js';
import { isChangedSinceLanded, isLanded } from './landed-folders.js';
import { committable, type SecretsHome, takeOutSecretValues } from './outside-secrets.js';

/** The paths a batch of the watcher talks about: both ends of a move. */
function pathsOf(change: DiskChange): string[] {
    if (change.kind === 'moved') {
        return [change.from, change.to];
    }

    return [change.path];
}

/**
 * Whether the disk holds something main has not noted. A path nobody has read and that
 * is not there stays quiet — nothing can have been missed — unless an import brought it, and a
 * path that cannot be read as text (a folder) is left out: its files report themselves.
 */
export async function isForeign(root: string, path: string): Promise<boolean> {
    if (isWriteTemporary(path)) {
        return false;
    }

    if (notedOnDisk(root, path) === undefined && isLanded(root, path)) {
        return isChangedSinceLanded(root, path);
    }

    const text = await readTextOrNull(join(root, path)).catch(() => undefined);

    return text !== undefined && !diskHolds(root, path, text);
}

/**
 * Whether the history is owed a path somebody else wrote. A value of a secret written into the
 * file goes to the store first, and a file that may not be committed as it is stays out of every
 * commit. An edit the app made waits for its calm under the path itself: it already names it.
 */
async function goesToHistory(root: string, path: string, home: SecretsHome): Promise<boolean> {
    // Taken out first: an edit of the app waiting for its calm commits what the disk holds too.
    const fit = await takeOutSecretValues(root, path, home);

    if (!fit) {
        // A commit still waiting for its calm would take the file as it is now.
        cancelCommit(root, path);

        return false;
    }

    return !hasPendingCommit(root, path);
}

/** How the history names what was written outside the app: the file, or how many of them. */
export function outsideChange(paths: readonly string[]): RepoChange {
    const [path] = paths;

    return paths.length === 1 && path !== undefined
        ? { kind: 'outside-edit', path }
        : { kind: 'outside-edits', count: paths.length };
}

/**
 * The commit of what somebody else wrote: one for all of it, under a key apart from the edits of
 * the app. Which of its files still go is asked again as it is made.
 */
export function outsideCommit(
    root: string,
    paths: readonly string[],
    home: SecretsHome,
): CommitRequest {
    return {
        root,
        key: 'outside:',
        paths: [...paths],
        change: outsideChange,
        fit: (part) => committable(root, part, home),
    };
}

/**
 * Takes the paths somebody else wrote: they go together to one commit, after the calm, and the
 * window is told which entities changed. In a turn the caller holds.
 */
export async function takeForeign(
    root: string,
    foreign: readonly string[],
    push: (entities: ChangedEntity[]) => void,
    home: SecretsHome,
): Promise<void> {
    const owed: string[] = [];

    for (const path of foreign) {
        if (await goesToHistory(root, path, home)) {
            owed.push(path);
        }

        await announceIfClashed(root, path);
    }

    if (owed.length > 0) {
        scheduleCommit(outsideCommit(root, owed, home));
    }

    const entities = entitiesOfPaths([...foreign]);

    if (entities.length > 0) {
        push(entities);
    }
}

/**
 * Takes one batch of the watcher: every path whose text is not what main noted of it is
 * somebody else's edit. What the app wrote itself is as noted and stays quiet. Runs in the turn
 * of the repo, so a write of the app in flight has finished noting what it wrote before its file
 * is judged.
 */
export function followOutsideChanges(
    root: string,
    changes: DiskChange[],
    push: (entities: ChangedEntity[]) => void,
    home: SecretsHome,
): Promise<void> {
    return inTurn(root, async () => {
        const foreign: string[] = [];

        for (const path of changes.flatMap(pathsOf)) {
            if (await isForeign(root, path)) {
                foreign.push(path);
            }
        }

        await takeForeign(root, foreign, push, home);
    });
}
