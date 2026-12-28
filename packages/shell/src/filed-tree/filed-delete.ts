import type { Result } from '@mandor/ipc';

import { fireAndForget } from '../fire-and-forget.js';
import { reloadPins } from '../pins/load-pins.js';
import type { PathNode } from '../tree/tree-paths.js';
import type { FiledTree } from './filed-tree-shape.js';

/** What a feature holds of the leaves under a line, while its deletion is out. */
export type FiledHold = {
    /** Lets go of what they had: their files are gone. */
    written: () => void;
    /** Gives it back: nothing was deleted. */
    takeBack: () => void;
};

/** How a feature takes its own leaves off the disk. A folder is the tree's. */
export type FiledLeaves<N> = {
    isLeaf: (node: N) => boolean;
    remove: (workspaceId: string, node: N) => Promise<Result<unknown>>;
    hold: (workspaceId: string, node: N) => FiledHold;
};

/**
 * Deletes leaves and folders: their rows leave the tree at once. A refusal brings the rows back
 * and leaves the files as they were. What was still to be written goes with them: a write that
 * landed after would put a file back.
 */
export async function deleteFiled<N extends PathNode<N>>(
    tree: FiledTree<N>,
    leaves: FiledLeaves<N>,
    workspaceId: string,
    lines: readonly N[],
): Promise<boolean> {
    const removals = lines.map((node) => {
        const held = leaves.hold(workspaceId, node);

        return {
            step: {
                change: { kind: 'remove' as const, path: node.path },
                write: () =>
                    leaves.isLeaf(node)
                        ? leaves.remove(workspaceId, node)
                        : tree.disk().deleteFolder({ workspaceId, folder: node.path }),
                written: () => {
                    // Read again, so the pin of what went is forgotten with it.
                    fireAndForget(reloadPins(workspaceId));
                    held.written();
                },
            },
            takeBack: held.takeBack,
        };
    });
    const removed = await tree.write(
        workspaceId,
        removals.map(({ step }) => step),
    );

    if (!removed) {
        removals.forEach(({ takeBack }) => {
            takeBack();
        });
    }

    return removed;
}
