import type { Result } from '@mandor/ipc';
import type { CollectionNode } from '@mandor/schema';
import { followWrite, isWithin, leftPath, madePath, rewrittenPath } from '@mandor/shell';

import { collectionStore } from '../collection-store.js';
import { nodeAt } from './node-at.js';
import type { TreeChange } from './tree-change.js';

/** One write of a gesture on the tree. */
export type TreeStep = {
    change: TreeChange;
    write: () => Promise<Result<unknown>>;
    written?: () => void;
};

/**
 * The step, followed until main answers it: whoever reads or writes what it changes waits for
 * that answer. `close` is for the one that was never sent: what it stood on was refused.
 */
export function followedStep(workspaceId: string, { change, write, written }: TreeStep) {
    let sent = false;
    const move = movedBy(workspaceId, change);
    const answered = followWrite({
        workspaceId,
        holdsUp: (path) => holdsUp(change, sent, path),
        pathAfter: (path, taken) => pathAfter(change, path, taken),
        makes: madePath(change),
        move,
    });

    return {
        close: (): void => {
            answered(false);
        },
        step: {
            change,
            write: async () => {
                sent = true;

                const result = await write();

                if (!result.ok) {
                    answered(false);
                }

                return result;
            },
            // Once what follows the change is done, so whoever waited finds the tabs moved.
            written: (): void => {
                written?.();
                move?.landed();
                answered(true);
            },
        },
    };
}

/**
 * Whether the file at `path` has to wait for it. What puts something there always does. What
 * takes it away or writes over it only once it is on its way: before that, the gesture itself is
 * waiting for what was typed to land where the thing still is, and waiting for it would never end.
 */
function holdsUp(change: TreeChange, sent: boolean, path: string): boolean {
    const made = madePath(change);

    if (made !== null && isWithin(path, made)) {
        return true;
    }

    const left = leftPath(change);

    return sent && ((left !== null && isWithin(path, left)) || rewrittenPath(change) === path);
}

/**
 * For a change that moves a node: where a path asked for before it is, once it landed. Something
 * read at the old path afterwards, not what was there as it landed, is a thing of its own again,
 * brought back from outside.
 */
function movedBy(workspaceId: string, change: TreeChange) {
    const left = leftPath(change);
    const made = madePath(change);

    if (left === null || made === null) {
        return undefined;
    }

    // Held weakly: a folder taken away from the tree is not kept for this.
    let gone: WeakRef<CollectionNode> | null = null;

    return {
        landed: (): void => {
            const node = readAt(workspaceId, left);

            gone = node === null ? null : new WeakRef(node);
        },
        isLeftAt: (path: string): boolean => isWithin(path, left) || isWithin(left, path),
        movedTo: (path: string): string => {
            const there = readAt(workspaceId, left);

            return isWithin(path, left) && (there === null || there === gone?.deref())
                ? `${made}${path.slice(left.length)}`
                : path;
        },
    };
}

/** The node the tree last read holds at the path, when it is the tree of that workspace. */
function readAt(workspaceId: string, path: string): CollectionNode | null {
    const { read, treeOf } = collectionStore.getState();

    return treeOf === workspaceId ? nodeAt(read, path) : null;
}

/** Where `path` is after the change, or nothing when there is nothing there to read or write. */
function pathAfter(change: TreeChange, path: string, taken: boolean): string | null {
    const made = madePath(change);

    if (!taken) {
        return made !== null && isWithin(path, made) ? null : path;
    }

    const left = leftPath(change);

    if (left === null || !isWithin(path, left)) {
        return path;
    }

    return made === null ? null : `${made}${path.slice(left.length)}`;
}
