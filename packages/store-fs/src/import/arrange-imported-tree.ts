import { docPlace } from '@mandor/schema';

import { readFolderTree } from '../tree/read-tree.js';
import { readTreeLevel } from '../tree/tree-level.js';
import { saveTreeOrder } from '../tree/tree-order.js';
import type { TreeLeaf, TreeNode, TreeSpace } from '../tree/tree-space.js';

/** The tree, what it held before the document and where each of its files is written. */
type Arrangement = {
    space: TreeSpace;
    standing: ReadonlySet<string>;
    rank: ReadonlyMap<string, number>;
};

/** The paths of everything a tree holds. */
export function pathsIn(nodes: readonly TreeNode<TreeLeaf>[]): string[] {
    return nodes.flatMap((node) =>
        'children' in node ? [node.path, ...pathsIn(node.children)] : [node.path],
    );
}

/** Where the document writes a file, or the first of those a folder holds. */
function rankOf(node: TreeNode<TreeLeaf>, rank: ReadonlyMap<string, number>): number {
    if ('children' in node) {
        return Math.min(...node.children.map((child) => rankOf(child, rank)));
    }

    return rank.get(node.name) ?? Number.MAX_SAFE_INTEGER;
}

/**
 * What is new in a level follows what stood, in the order the document writes it, as with the
 * collections. A level with a saved order takes it there; one without that reads that way already
 * is left alone and gets no order of its own.
 */
async function arrangeLevel(
    ask: Arrangement,
    folder: string,
    nodes: readonly TreeNode<TreeLeaf>[],
): Promise<void> {
    const kept = nodes.filter((node) => ask.standing.has(node.path));
    const fresh = nodes
        .filter((node) => !ask.standing.has(node.path))
        .toSorted((one, other) => rankOf(one, ask.rank) - rankOf(other, ask.rank));

    if (fresh.length > 0) {
        await saveLevel(ask, folder, nodes, [...kept, ...fresh]);
    }

    for (const node of nodes) {
        if ('children' in node) {
            await arrangeLevel(ask, node.path, node.children);
        }
    }
}

async function saveLevel(
    { space }: Arrangement,
    folder: string,
    reads: readonly TreeNode<TreeLeaf>[],
    wanted: readonly TreeNode<TreeLeaf>[],
): Promise<void> {
    const { order } = await readTreeLevel(space, folder);

    if (order.length > 0 || wanted.some((node, at) => node !== reads[at])) {
        const keys = wanted.map((node) => docPlace(node.path).key);

        await saveTreeOrder(space, folder, keys);
    }
}

/**
 * Orders the files and folders an import added as its document writes them. `standing` are the
 * paths it found and `names` the files of the document, in its order.
 */
export async function arrangeImportedTree(
    space: TreeSpace,
    standing: ReadonlySet<string>,
    names: readonly string[],
): Promise<void> {
    const rank = new Map(names.map((name, at) => [name, at]));
    const nodes = await readFolderTree(space);

    await arrangeLevel({ space, standing, rank }, '', nodes);
}
