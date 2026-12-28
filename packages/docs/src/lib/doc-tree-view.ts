import type { DocNode } from '@mandor/schema';
import { isCopy, type FiledView } from '@mandor/shell';

import { activateDocLine } from './activate-doc-line.js';
import { cancelDocNaming } from './cancel-doc-naming.js';
import { docLineOf } from './doc-line-of.js';
import { docTree } from './doc-tree.js';
import { renameDocLine } from './rename-doc.js';

/** How the tree of docs answers a press, a rename and an Escape. */
export const docTreeView: FiledView<DocNode> = {
    tree: docTree,
    part: 'doc',
    lineOf: docLineOf,
    activate: activateDocLine,
    // A copy has no name of its own to give: its title would go to the other file.
    renamable: (node) => !isCopy(node),
    rename: renameDocLine,
    cancelNaming: cancelDocNaming,
};
