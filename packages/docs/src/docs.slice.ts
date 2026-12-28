import type { ErrorCode } from '@mandor/ipc';
import type { DocNode, FiledDoc } from '@mandor/schema';
import type { PendingOf, TreeChange } from '@mandor/shell';

/** One change of the tree of docs, on its way to the disk. */
export type DocChange = TreeChange<DocNode>;

export type DocsSlice = {
    /** The paths asked to be deleted, while the question stands. */
    deleting: readonly string[] | null;
    /** What the last read or write was refused with, until whoever draws it has said so. */
    error: ErrorCode | null;
    /** What the last refusal was about, in the words the person typed, for the notice to keep. */
    errorDetail: string | undefined;
    /** The docs of the open workspace in reading order, each with the folders it sits in. */
    docs: FiledDoc[];
    /** The docs and their folders, as the lateral draws them. */
    nodes: DocNode[];
    /** The tree as disk answered it last, which `nodes` is drawn over. */
    onDisk: DocNode[];
    /** What was asked for and main has not confirmed: painted on the tree, and dropped then. */
    pending: readonly PendingOf<DocChange>[];
    /** Whether the list of the open workspace has landed: until then, no doc has a title. */
    listed: boolean;
    /** The paths of the folders of each workspace that were closed; the rest stand open. */
    folded: Record<string, readonly string[]>;
    /** The paths of the lines taken in the tree. */
    selected: readonly string[];
    /** The section a followed link asked for, until the page of its doc has gone there. */
    sought: { resource: string; section: string } | null;
    /** Resources whose text was asked for and has not arrived. */
    reading: string[];
    /** The path of the line being renamed in place, if any. */
    renaming: string | null;
    /**
     * Whether the row being renamed was made a moment ago and this field is the first name it
     * gets: Escape there takes the making back. Any other rename, and any end of this one, clears it.
     */
    justMade: boolean;
    /** The text of each doc, by resource: two tabs on one file share one entry. */
    texts: Record<string, string>;
    /**
     * The words of each collection or folder a tab showed, by `folderKey`: the description in its
     * own file. Read once per place, and again when the tree changes on disk.
     */
    folderDescriptions: Record<string, string>;
};

export function initialDocsSlice(): DocsSlice {
    return {
        deleting: null,
        docs: [],
        nodes: [],
        onDisk: [],
        pending: [],
        listed: false,
        folded: {},
        selected: [],
        error: null,
        errorDetail: undefined,
        reading: [],
        renaming: null,
        sought: null,
        justMade: false,
        texts: {},
        folderDescriptions: {},
    };
}
