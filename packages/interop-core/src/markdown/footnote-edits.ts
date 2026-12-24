import type { Root } from 'mdast';

import { type Edit, spanOf } from './markdown-edits.js';
import { nodesFrom, ofType } from './markdown-tree.js';

const OPENING = '[^'.length;

/** The footnotes of a text under names of its own: two texts put together both call their first one `1`. */
export function footnoteEdits(root: Root, owner: string): Edit[] {
    const nodes = nodesFrom(root);

    return [...ofType(nodes, 'footnoteReference'), ...ofType(nodes, 'footnoteDefinition')]
        .map((note) => spanOf(note).start + OPENING)
        .map((at) => ({ start: at, end: at, text: `${owner}-` }));
}
