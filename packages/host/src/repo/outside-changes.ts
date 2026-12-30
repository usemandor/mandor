import type { RepoChange } from '@mandor/git';
import type { ChangedEntity } from '@mandor/schema';
import { type DiskChange, distrustListed, heldByBatches, inRepoTurn } from '@mandor/store-fs';
import { join } from 'node:path';

import {
    cancelCommit,
    type CommitRequest,
    hasPendingCommit,
    scheduleCommit,
} from './commit-scheduler.js';
import { announceIfClashed } from './conflict-events.js';
import { entitiesOfPaths } from './entities-of-paths.js';
import { foreignPaths } from './foreign-paths.js';
import { committable, type SecretsHome, takeOutSecretValues } from './outside-secrets.js';
import { rememberDisk } from './remember-disk.js';

/** The paths a batch of the watcher talks about: both ends of a move. */
function pathsOf(change: DiskChange): string[] {
    if (change.kind === 'moved') {
        return [change.from, change.to];
    }

    return [change.path];
}

/** Where a batch says something new stands: a folder there came with files nobody may name. */
function arrivalsOf(changes: readonly DiskChange[]): string[] {
    const arrived = changes.filter((change) => change.kind === 'arrived');
    const moved = changes.filter((change) => change.kind === 'moved');

    return [...arrived.map(({ path }) => path), ...moved.map(({ to }) => to)];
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
 * the app. Which of its files still go is asked again as it is made. What a batch of the command
 * line is still writing waits for it, which saves it all in one.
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
        later: (part) => heldByBatches(root, part),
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

    // Noted as they are now: what happens to them next is told from this, and only once.
    await rememberDisk(root, [...foreign]);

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
    const named = changes.flatMap(pathsOf);

    // Before anything waits: the window may ask for its tree at any moment.
    distrustListed(named.map((path) => join(root, path)));

    return inRepoTurn(root, async () => {
        const foreign = await foreignPaths(root, named, arrivalsOf(changes));

        await takeForeign(root, foreign, push, home);
    });
}
