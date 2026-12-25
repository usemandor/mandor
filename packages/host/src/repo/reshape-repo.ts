import { commitMessage, commitPaths, type RepoChange } from '@mandor/git';
import { globalsFile, inTurn, repoFile, repoRelative } from '@mandor/store-fs';

import { trackWrite } from '../runtime/write-drain.js';
import { announceCommitted } from './commit-events.js';
import { flushCommits } from './commit-scheduler.js';
import { commitOwed } from './leftovers.js';
import { rememberSeen } from './known-texts.js';
import { rememberDisk, unreadUnder } from './remember-disk.js';

/**
 * Every path the change touches, the ones it leaves as much as the ones it lands on. A change
 * whose paths only exist once it is done — a workspace takes its id from what was made — names
 * them from the answer of the work.
 */
export type ReshapeRepoRequest<T = unknown> = {
    root: string;
    paths: string[] | ((result: T) => string[]);
    change: RepoChange;
};

/** Changes of structure whose result the window has not seen: it keeps the base it had. */
const UNREAD_BY_WINDOW: ReadonlySet<RepoChange['kind']> = new Set([
    'resolve-conflict',
    'migrate-format',
]);

/** The documents of the repo itself: any change of structure may rewrite them, named or not. */
function repoDocuments(root: string): string[] {
    return [repoRelative(root, repoFile(root)), repoRelative(root, globalsFile(root))];
}

/**
 * The door for a change of structure — create, rename, move, delete, import, empty: the work
 * and its commit happen in the act. It touches several paths at once, and a commit waiting on a
 * path that just moved would be left with a pathspec that matches nothing.
 *
 * What was waiting for the calm is committed first, under its own message, so the history reads
 * in the order the user acted.
 */
export function reshapeRepo<T>(request: ReshapeRepoRequest<T>, work: () => Promise<T>): Promise<T> {
    return trackWrite(reshape(request, work));
}

async function reshape<T>(request: ReshapeRepoRequest<T>, work: () => Promise<T>): Promise<T> {
    const { root, paths, change } = request;

    await flushCommits(root);

    return inTurn(root, async () => {
        const places = typeof paths === 'function' ? repoDocuments(root) : paths;

        // What the tree already held at a place is committed before the work changes it.
        await commitOwed(root, places);

        const unread = await unreadUnder(root, places);
        const result = await work();
        const touched = typeof paths === 'function' ? paths(result) : paths;

        // Places only the work can name: what it left alone there keeps a commit of its own.
        await commitOwed(root, touched);
        await rememberDisk(root, touched);

        if (!UNREAD_BY_WINDOW.has(change.kind)) {
            rememberSeen(root, touched, unread);
        }

        if (await commitPaths(root, touched, commitMessage(change))) {
            announceCommitted(root);
        }

        return result;
    });
}
