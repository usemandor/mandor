import type { ErrorCode } from '@mandor/ipc';
import type { CollectionNode } from '@mandor/schema';

export type CollectionSlice = {
    /** The tree of the open workspace: structure, names and order, and no item bodies. */
    nodes: CollectionNode[];
    /**
     * The workspace whose tree `nodes` is, once its read landed. Until then a path the tree does
     * not hold is one not read yet, and no tab may call it gone.
     */
    treeOf: string | null;
    /** Whether a read of the tree is on its way, or asked for behind the one that is. */
    reading: boolean;
    /**
     * Folded folders, by workspace. What is written down is what somebody closed, because a
     * tree arrives open: storing the open ones instead would fold everything nobody touched.
     */
    folded: Record<string, string[]>;
    /**
     * The items, by workspace, whose examples somebody hid. As with `folded`, what is written
     * down is what somebody closed: an item arrives with its examples in sight, because an
     * example nobody finds is one nobody opens.
     */
    examplesClosed: Record<string, string[]>;
    /** The path being renamed in place, if any. */
    renaming: string | null;
    /**
     * Whether the row being renamed was made a moment ago and this field is the first name it
     * gets: Escape there takes the making back. Any other rename, and any end of this one, clears it.
     */
    justMade: boolean;
    /** The paths taken in the tree, in the order it stands. Many at once with Ctrl and Shift. */
    selected: string[];
    /** The paths waiting for an answer to «delete these?», until the question is closed. */
    deleting: string[] | null;
    /** What the last write or read was refused with, until whoever draws it has said so. */
    error: ErrorCode | null;
    /** The section each tab of a folder shows, by the id of the tab: a view, never a file. */
    folderSections: Record<string, string>;
};

export function initialCollectionSlice(): CollectionSlice {
    return {
        nodes: [],
        treeOf: null,
        reading: false,
        folded: {},
        examplesClosed: {},
        renaming: null,
        justMade: false,
        selected: [],
        deleting: null,
        error: null,
        folderSections: {},
    };
}
