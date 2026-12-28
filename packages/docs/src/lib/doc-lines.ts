import type { DocNode } from '@mandor/schema';

/** One line of the tree of docs on screen. A folder says whether it is open. */
export type DocLine = { id: string; level: number; expanded: boolean | undefined; node: DocNode };

/** The tree flattened to lines, as far as its folders are open. */
export function docLines(
    nodes: readonly DocNode[],
    folded: readonly string[],
    level = 1,
): DocLine[] {
    return nodes.flatMap((node) => {
        if (node.kind === 'doc') {
            return [{ id: node.path, level, expanded: undefined, node }];
        }

        const expanded = !folded.includes(node.path);
        const line = { id: node.path, level, expanded, node };

        return expanded ? [line, ...docLines(node.children, folded, level + 1)] : [line];
    });
}
