import { stat } from 'node:fs/promises';
import { join } from 'node:path';

import type { RepoChange } from '@mandor/git';
import { inRepoTurn } from '@mandor/store-fs';

import { trackWrite } from '../runtime/write-drain.js';
import { scheduleCommit } from './commit-scheduler.js';
import { announceIfClashed } from './conflict-events.js';
import { commitOwed } from './leftovers.js';

/**
 * Where an edit landed and how its commit will read. `path` is relative to the repo root. The
 * change may still be on its way: a name read from disk is started beside the work and awaited
 * after it, because an await ahead of the turn lets a later request queue first.
 */
export type WriteInRepoRequest = {
    root: string;
    /** A function for a file that can move: asked in the turn, so a write follows the move. */
    path: string | (() => string);
    /** A function is asked in the turn too, with the path the write landed on. */
    change: RepoChange | Promise<RepoChange> | ((path: string) => Promise<RepoChange>);
};

/**
 * An edit waits for a pause in the typing and a workspace can be deleted in the meantime; landing
 * after that, it would make the folder of the workspace again.
 */
async function assertWorkspaceStands(root: string, path: string): Promise<void> {
    const [area, id] = path.split('/');

    if (area === 'workspaces' && id !== undefined) {
        await stat(join(root, area, id));
    }
}

/**
 * The door for editing the content of one entity: the work runs in the turn of the repo and the
 * commit of its path is left for after the calm. A pause in the work is one commit, whatever
 * the number of saves it held, and what the work wrote is the only thing that commit holds.
 *
 * The work is held where the exit can wait for it: an edit that arrives as the window goes away
 * has to land before the process does. Work that failed schedules nothing: whatever it half wrote is not a change worth a commit,
 * and the error reaches the caller as it left the work.
 */
export async function writeInRepo<T>(
    request: WriteInRepoRequest,
    work: (path: string) => Promise<T>,
): Promise<T> {
    // The turn of the repo is also what keeps two git writes apart: git takes `.git/index.lock`
    // for every commit, restore or merge and refuses a second writer.
    const { result, path, change } = await trackWrite(
        inRepoTurn(request.root, async () => {
            const path = typeof request.path === 'function' ? request.path() : request.path;

            await assertWorkspaceStands(request.root, path);
            // What the tree already held at the path lands first, under its own message.
            await commitOwed(request.root, [path]);

            const result = await work(path);
            const change =
                typeof request.change === 'function' ? await request.change(path) : request.change;

            return { result, path, change };
        }),
    );

    await announceIfClashed(request.root, path);
    scheduleCommit({ root: request.root, key: path, paths: [path], change: await change });

    return result;
}
