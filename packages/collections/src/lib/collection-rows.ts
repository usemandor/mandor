import type { CollectionItemExample, CollectionItemNode, CollectionNode } from '@mandor/schema';
import type { TreeLine } from '@mandor/ui';

import { exampleRowId } from './example-row-id.js';
import { isGroup } from './group-nodes.js';

/**
 * A line of the tree, and the node the collection draws on it. On the line of an example the
 * node is the item the example hangs from.
 */
export type CollectionRow = TreeLine & {
    node: CollectionNode;
    example?: CollectionItemExample | undefined;
};

/**
 * The tree as the list draws it: one row per visible node, deepest last. Flat is what a window
 * can draw a part of; the levels travel on the rows so nothing downstream has to walk the tree
 * again to know how deep a row is. An item with examples is a row that opens, and shows its
 * examples one level further in once somebody opened them.
 *
 * The open paths are looked up in sets: searched in their lists for every node, a
 * tree of three thousand folded groups took 78 ms each time it was laid out.
 */
export function collectionRows(
    nodes: readonly CollectionNode[],
    folders: readonly string[],
    examples: readonly string[],
): CollectionRow[] {
    return rowsIn(new Set(folders), new Set(examples), nodes, 1);
}

function rowsIn(
    folders: ReadonlySet<string>,
    open: ReadonlySet<string>,
    nodes: readonly CollectionNode[],
    level: number,
): CollectionRow[] {
    return nodes.flatMap((node) => nodeRows(folders, open, node, level));
}

function nodeRows(
    folders: ReadonlySet<string>,
    open: ReadonlySet<string>,
    node: CollectionNode,
    level: number,
): CollectionRow[] {
    if (!isGroup(node)) {
        return itemRows(open, node, level);
    }

    const expanded = folders.has(node.path);
    const row: CollectionRow = { expanded, id: node.path, level, node };

    if (!expanded) {
        return [row];
    }

    return [row, ...rowsIn(folders, open, node.children, level + 1)];
}

function itemRows(
    open: ReadonlySet<string>,
    node: CollectionItemNode,
    level: number,
): CollectionRow[] {
    const { examples } = node;

    if (examples === undefined) {
        return [{ id: node.path, level, node }];
    }

    const expanded = open.has(node.path);
    const row: CollectionRow = { expanded, id: node.path, level, node };

    return expanded ? [row, ...exampleRows(node, examples, level + 1)] : [row];
}

function exampleRows(
    node: CollectionItemNode,
    examples: readonly CollectionItemExample[],
    level: number,
): CollectionRow[] {
    return examples.map((example) => ({
        id: exampleRowId(node.path, example.key),
        level,
        node,
        example,
    }));
}
