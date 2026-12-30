import type { OpenFolders } from '../sidebar/open-folders.js';
import type { FiledNode } from './filed-node.js';

/** One line of a tree on screen. A folder says whether it is open. */
export type FiledLine<N> = { id: string; level: number; expanded: boolean | undefined; node: N };

/** The tree flattened to lines, as far as its folders are open. */
export function filedLines<N extends FiledNode<N>>(
    nodes: readonly N[],
    open: OpenFolders,
): FiledLine<N>[] {
    return linesIn(new Set(open), nodes, 1);
}

function linesIn<N extends FiledNode<N>>(
    open: ReadonlySet<string>,
    nodes: readonly N[],
    level: number,
): FiledLine<N>[] {
    return nodes.flatMap((node) => {
        if (node.children === undefined) {
            return [{ id: node.path, level, expanded: undefined, node }];
        }

        const expanded = open.has(node.path);
        const line = { id: node.path, level, expanded, node };

        return expanded ? [line, ...linesIn(open, node.children as N[], level + 1)] : [line];
    });
}
