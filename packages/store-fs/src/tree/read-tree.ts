import { basename } from 'node:path';

import { arrangedDocs, childPath } from '@mandor/schema';

import { inClaimOrder, treeEntries } from './tree-entries.js';
import { readTreeLevel } from './tree-level.js';
import { treeFileAt, treeFolderDir } from './tree-path.js';
import type { TreeFolderNode, TreeLeaf, TreeNode, TreeSpace } from './tree-space.js';

/** The key a node is named by in the order of its level. */
export function treeKey({ path }: { path: string }): string {
    return basename(path);
}

/** A folder without its file, or with one nobody can read, is called like its directory. */
async function folderNode<Leaf extends TreeLeaf>(
    space: TreeSpace<Leaf>,
    path: string,
): Promise<TreeFolderNode<Leaf>> {
    const [{ name }, children] = await Promise.all([
        readTreeLevel(space, path),
        levelNodes(space, path),
    ]);

    return { kind: 'folder', path, title: name ?? basename(path), children };
}

/** What hangs from one folder, in the order it reads. */
export async function levelNodes<Leaf extends TreeLeaf>(
    space: TreeSpace<Leaf>,
    folder: string,
): Promise<TreeNode<Leaf>[]> {
    const { files, folders } = await treeEntries(treeFolderDir(space, folder), space.kind.isFile);
    const leafOf = (fileName: string) => {
        const path = childPath(folder, fileName);

        return space.kind.leaf(treeFileAt(space, path), path, fileName);
    };

    const [{ order }, ...nodes] = await Promise.all([
        readTreeLevel(space, folder),
        ...files.map(leafOf),
        ...folders.map((id) => folderNode(space, childPath(folder, id))),
    ]);
    const entries = nodes.map((node) => ({ key: treeKey(node), title: node.title, node }));

    return arrangedDocs(order, entries).map((entry) => entry.node);
}

/** Whether a node of a tree is one of its folders. */
export function isFolderNode<Leaf extends TreeLeaf>(
    node: TreeNode<Leaf>,
): node is TreeFolderNode<Leaf> {
    return 'children' in node;
}

/** The path each name is read and written by: the one `treeFile` finds. */
function claimsOf<Leaf extends TreeLeaf>(
    space: TreeSpace<Leaf>,
    nodes: readonly TreeNode<Leaf>[],
    claims = new Map<string, string>(),
): ReadonlyMap<string, string> {
    for (const node of nodes) {
        if (!isFolderNode(node) && !claims.has(space.kind.claimed(node.name))) {
            claims.set(space.kind.claimed(node.name), node.path);
        }
    }

    for (const node of inClaimOrder(nodes, treeKey)) {
        if (isFolderNode(node)) {
            claimsOf(space, node.children, claims);
        }
    }

    return claims;
}

/** Every other file of a claimed name stays in the tree, marked: nothing is hidden. */
function marked<Leaf extends TreeLeaf>(
    space: TreeSpace<Leaf>,
    nodes: readonly TreeNode<Leaf>[],
    claims: ReadonlyMap<string, string>,
): TreeNode<Leaf>[] {
    return nodes.map((node): TreeNode<Leaf> => {
        if (isFolderNode(node)) {
            return { ...node, children: marked(space, node.children, claims) };
        }

        const claim = claims.get(space.kind.claimed(node.name));

        return claim === node.path ? node : { ...node, duplicate: true };
    });
}

/** The files of a tree with their folders, each level in its order. */
export async function readTree<Leaf extends TreeLeaf>(
    space: TreeSpace<Leaf>,
): Promise<TreeNode<Leaf>[]> {
    const nodes = await levelNodes(space, '');

    return marked(space, nodes, claimsOf(space, nodes));
}
