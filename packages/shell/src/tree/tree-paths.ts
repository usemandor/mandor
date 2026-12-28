/**
 * A node of a tree of the lateral: where it sits, the names of its way there joined by slashes,
 * and what it holds when it is a folder. A leaf has no `children` at all.
 */
export type PathNode<N> = { path: string; children?: readonly N[] | undefined };

/** A path cut in the folder it hangs from and the key it has there. */
export function cutPath(path: string): { parent: string; key: string } {
    const at = path.lastIndexOf('/');

    return at < 0
        ? { parent: '', key: path }
        : { parent: path.slice(0, at), key: path.slice(at + 1) };
}

/** Whether `path` is `root` or hangs from it. */
export function isWithin(path: string, root: string): boolean {
    return path === root || path.startsWith(`${root}/`);
}

/** The node a path names, or `null` when no node answers to it. */
export function treeNodeAt<N extends PathNode<N>>(nodes: readonly N[], path: string): N | null {
    for (const node of nodes) {
        if (node.path === path) {
            return node;
        }

        if (node.children !== undefined && isWithin(path, node.path)) {
            return treeNodeAt(node.children, path);
        }
    }

    return null;
}

/** What a folder holds, or the top level when no folder was named. */
export function siblingsIn<N extends PathNode<N>>(
    nodes: readonly N[],
    parent: string,
): readonly N[] {
    if (parent === '') {
        return nodes;
    }

    return treeNodeAt(nodes, parent)?.children ?? [];
}
