import type { RowActivation } from '@mandor/ui';

import type { FiledLine } from './filed-lines.js';
import type { FiledTree } from './filed-tree-shape.js';

/** A tree of the lateral as its feature draws it: what a press, a rename and an Escape mean. */
export type FiledView<N> = {
    tree: FiledTree<N>;
    /** The word its parts are named by: `doc`, `model`. */
    part: string;
    /** The line of the resource a tab holds, when it is one of this tree. */
    lineOf: (nodes: readonly N[], resource: string | null, workspaceId: string) => string | null;
    activate: (workspaceId: string, line: FiledLine<N>, activation: RowActivation) => void;
    /** Whether a line has a name of its own to give. */
    renamable: (node: N) => boolean;
    rename: (workspaceId: string, node: N, name: string) => Promise<void>;
    /** Escape on the name field. */
    cancelNaming: (workspaceId: string, node: N) => Promise<void>;
};
