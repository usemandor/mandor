import type { RepoChange } from '@mandor/git';
import { globalsFile, repoFile, repoRelative, inRepoTurn } from '@mandor/store-fs';

import { trackWrite } from '../runtime/write-drain.js';
import { announceCommitFailed } from './commit-events.js';
import { commitHeld, flushCommits } from './commit-scheduler.js';
import { commitOwed } from './leftovers.js';
import { rememberDisk, rememberSeen, unreadUnder } from './remember-disk.js';

/**
 * Every path the change touches, the ones it leaves as much as the ones it lands on. A change
 * whose paths only exist once it is done — a workspace takes its id from what was made — names
 * them from the answer of the work. A change that reads how to name itself from the disk is
 * asked in its turn, before the work: by then whatever was asked before it has landed.
 */
export type ReshapeRepoRequest<T = unknown> = {
    root: string;
    paths: string[] | ((result: T) => string[]);
    /** Paths of files that can move while the change waits: asked in its turn, before the work. */
    found?: () => string[] | Promise<string[]>;
    change: RepoChange | (() => Promise<RepoChange>);
};

/** Changes of structure whose result the window has not seen: it keeps the base it had. */
const UNREAD_BY_WINDOW: ReadonlySet<RepoChange['kind']> = new Set([
    // The window is told where the file is, never what it holds, and it may be large.
    'resolve-conflict',
    // What calls the model was rewritten under an open tab: its next save is laid over the rename.
    'rename-model',
    'migrate-format',
]);

/** The documents of the repo itself: any change of structure may rewrite them, named or not. */
function repoDocuments(root: string): string[] {
    return [repoRelative(root, repoFile(root)), repoRelative(root, globalsFile(root))];
}

/**
 * The door for a change of structure — create, rename, move, delete, import, empty. It is
 * answered as soon as the disk holds it, so the window never waits for git; its commit follows
 * in the same turn of the repo, which the exit waits for. A commit git refuses then is nothing
 * the answer can say: it waits to be tried again, like any other.
 *
 * It touches several paths at once, and a commit waiting on a path that just moved would be left
 * with a pathspec that matches nothing: what was waiting for the calm is committed first, under
 * its own message, so the history reads in the order the user acted.
 */
export function reshapeRepo<T>(request: ReshapeRepoRequest<T>, work: () => Promise<T>): Promise<T> {
    return new Promise((answer, refuse) => {
        void trackWrite(reshape(request, work, answer)).catch(refuse);
    });
}

function reshape<T>(
    request: ReshapeRepoRequest<T>,
    work: () => Promise<T>,
    answer: (result: T) => void,
): Promise<void> {
    const { root, paths } = request;

    // Neither is waited for here: both ask for their turns as they are called, so what waited
    // goes ahead of this change, and this change ahead of whatever is asked next.
    void flushCommits(root).catch((error: unknown) => {
        announceCommitFailed(root, error);
    });

    return inRepoTurn(root, async () => {
        const found = (await request.found?.()) ?? [];
        const places = [...(typeof paths === 'function' ? repoDocuments(root) : paths), ...found];

        // What the tree already held at a place is committed before the work changes it.
        await commitOwed(root, places);

        const change = await namedAs(request.change);
        const unread = await unreadUnder(root, places);
        const result = await work();
        const touched = [...(typeof paths === 'function' ? paths(result) : paths), ...found];

        // Places only the work can name: what it left alone there keeps a commit of its own.
        await commitOwed(root, touched);
        await rememberDisk(root, touched);

        if (!UNREAD_BY_WINDOW.has(change.kind)) {
            await rememberSeen(root, touched, unread);
        }

        answer(result);
        await commitHeld({ root, key: `reshape:${touched.join('\n')}`, paths: touched, change });
    });
}

function namedAs(change: ReshapeRepoRequest['change']): RepoChange | Promise<RepoChange> {
    return typeof change === 'function' ? change() : change;
}
