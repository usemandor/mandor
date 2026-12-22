import type { Nodes, Root } from 'mdast';

import { type Edit, spanOf } from './markdown-edits.js';
import { childrenOf } from './markdown-tree.js';

/** What only exists by what it holds: a quote or a list of nothing is a mark alone. */
const SHELLS: ReadonlySet<Nodes['type']> = new Set(['blockquote', 'list', 'listItem']);

/**
 * The definitions of the links, taken out of the text. A quote or a list with nothing else goes
 * with them: the `-` left alone below a paragraph would turn it into a heading.
 */
export function definitionRemovals(root: Root): Edit[] {
    return root.children.flatMap((node) =>
        isOnlyDefinitions(node) ? [{ ...spanOf(node), text: '' }] : removalsIn(node),
    );
}

/** Inside a quote or a list, what follows takes the place, next to the mark that opens it. */
function removalsIn(parent: Nodes): Edit[] {
    const children = childrenOf(parent);

    return children.flatMap((node, index) => {
        const next = children[index + 1];

        if (!isOnlyDefinitions(node)) {
            return removalsIn(node);
        }

        return [
            {
                ...spanOf(node),
                ...(next === undefined ? {} : { end: spanOf(next).start }),
                text: '',
            },
        ];
    });
}

function isOnlyDefinitions(node: Nodes): boolean {
    const children = childrenOf(node);

    return (
        node.type === 'definition' ||
        (SHELLS.has(node.type) && children.length > 0 && children.every(isOnlyDefinitions))
    );
}
