import type { ErrorCode } from '@mandor/ipc';

import type { PendingOf } from '../tree/drawn-changes.js';
import type { TreeChange } from '../tree/tree-change.js';

/** What a feature with a tree of folders and leaves keeps of it. */
export type FiledSlice<N> = {
    /** The paths asked to be deleted, while the question stands. */
    deleting: readonly string[] | null;
    /** What the last read or write was refused with, until whoever draws it has said so. */
    error: ErrorCode | null;
    /** What the last refusal was about, in the words the person typed, for the notice to keep. */
    errorDetail: string | undefined;
    /** The tree as the lateral draws it. */
    nodes: N[];
    /** The tree as disk answered it last, which `nodes` is drawn over. */
    onDisk: N[];
    /** What was asked for and main has not confirmed: painted on the tree, and dropped then. */
    pending: readonly PendingOf<TreeChange<N>>[];
    /** Whether the tree of the open workspace has landed: until then, no line has a title. */
    listed: boolean;
    /** The paths of the folders of each workspace that were closed; the rest stand open. */
    folded: Record<string, readonly string[]>;
    /** The paths of the lines taken in the tree. */
    selected: readonly string[];
    /** The path of the line being renamed in place, if any. */
    renaming: string | null;
    /**
     * Whether the row being renamed was made a moment ago and this field is the first name it
     * gets: Escape there takes the making back. Any other rename, and any end of this one, clears it.
     */
    justMade: boolean;
};

export function initialFiledSlice<N>(): FiledSlice<N> {
    return {
        deleting: null,
        error: null,
        errorDetail: undefined,
        nodes: [],
        onDisk: [],
        pending: [],
        listed: false,
        folded: {},
        selected: [],
        renaming: null,
        justMade: false,
    };
}
