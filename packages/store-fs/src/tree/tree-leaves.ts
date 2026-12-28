import type { TreeLeaf, TreeNode } from './tree-space.js';

/** A file of a tree with the names of the folders it sits in, the outermost first. */
export type FiledLeaf<Leaf> = { leaf: Leaf; folder: string[] };

/**
 * The files of a tree in the order it is read: depth first, a folder where it stands. A file that
 * repeats the name of another is not one of its own, so it is not among them.
 */
export function leavesOfTree<Leaf extends TreeLeaf>(
    nodes: readonly TreeNode<Leaf>[],
    folder: string[] = [],
): FiledLeaf<Leaf>[] {
    return nodes.flatMap((node): FiledLeaf<Leaf>[] => {
        if ('children' in node) {
            return leavesOfTree(node.children, [...folder, node.title]);
        }

        return node.duplicate === true ? [] : [{ leaf: node, folder }];
    });
}
