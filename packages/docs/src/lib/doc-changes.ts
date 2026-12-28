import type { DocNode } from '@mandor/schema';
import { applyFiledChange } from '@mandor/shell';

import type { DocChange } from '../docs.slice.js';

function named(node: DocNode, title: string): DocNode {
    return node.title === title ? node : { ...node, title };
}

/** The tree with one change done on it, a level read by title staying by title. */
export function applyDocChange(nodes: DocNode[], change: DocChange): DocNode[] {
    return applyFiledChange(nodes, change, named);
}
