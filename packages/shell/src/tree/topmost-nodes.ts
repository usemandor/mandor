import type { PathNode } from './tree-paths.js';

/**
 * The nodes that a gesture on many paths acts on, in the order the tree stands. A folder taken
 * along with something inside it answers for both: deleting or moving it already carries what it
 * holds, and acting on the inner one afterwards would reach a path that is gone. A path no node
 * answers to — the entry being named, a node deleted meanwhile — is left out.
 */
export function topmostNodes<N extends PathNode<N>>(
    nodes: readonly N[],
    paths: readonly string[],
): N[] {
    const taken = new Set(paths);

    return nodes.flatMap((node) => topmostUnder(node, taken));
}

function topmostUnder<N extends PathNode<N>>(node: N, taken: ReadonlySet<string>): N[] {
    if (taken.has(node.path)) {
        return [node];
    }

    return (node.children ?? []).flatMap((child) => topmostUnder(child, taken));
}
