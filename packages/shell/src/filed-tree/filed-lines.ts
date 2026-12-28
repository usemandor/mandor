import type { FiledNode } from './filed-node.js';

/** One line of a tree on screen. A folder says whether it is open. */
export type FiledLine<N> = { id: string; level: number; expanded: boolean | undefined; node: N };

/** The tree flattened to lines, as far as its folders are open. */
export function filedLines<N extends FiledNode<N>>(
    nodes: readonly N[],
    folded: readonly string[],
    level = 1,
): FiledLine<N>[] {
    return nodes.flatMap((node) => {
        if (node.children === undefined) {
            return [{ id: node.path, level, expanded: undefined, node }];
        }

        const expanded = !folded.includes(node.path);
        const line = { id: node.path, level, expanded, node };

        return expanded ? [line, ...filedLines(node.children as N[], folded, level + 1)] : [line];
    });
}
