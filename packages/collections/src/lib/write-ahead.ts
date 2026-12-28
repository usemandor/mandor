import {
    buildsOn,
    changedPaths,
    createAheadQueue,
    settleTypedWrites,
    writeAhead as sendAhead,
    type AheadList,
} from '@mandor/shell';

import { collectionStore } from '../collection-store.js';
import type { PendingChange } from './drawn-tree.js';
import { loadCollection } from './load-collection.js';
import { followedStep, type TreeStep } from './tree-writes.js';

const QUEUE = createAheadQueue();

function treeList(workspaceId: string): AheadList<PendingChange> {
    return {
        queue: QUEUE,
        painted: () => collectionStore.getState().pending,
        paint: (changes) => {
            collectionStore.getState().paint(changes);
        },
        drop: (changes) => {
            collectionStore.getState().drop(changes);
        },
        buildsOn: (later, earlier) => buildsOn(later.change, earlier.change),
        // What a tab typed reaches its file before that file moves or goes.
        settle: settleTypedWrites,
        refused: (code) => {
            collectionStore.getState().setError(code);
        },
        read: (changes) =>
            loadCollection(
                workspaceId,
                changes.flatMap(({ change }) => changedPaths(change)),
            ),
    };
}

/** A change of structure of the tree: painted in the same gesture, written behind it. */
export async function writeAhead(
    workspaceId: string,
    steps: readonly TreeStep[],
): Promise<boolean> {
    const followed = steps.map((step) => followedStep(workspaceId, step));

    try {
        return await sendAhead(
            treeList(workspaceId),
            followed.map(({ step: { change, ...step } }) => ({
                ...step,
                change: { workspaceId, change },
            })),
        );
    } finally {
        followed.forEach(({ close }) => {
            close();
        });
    }
}
