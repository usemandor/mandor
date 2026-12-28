import type { DocNode, FiledDoc } from '@mandor/schema';
import { initialFiledSlice, type FiledSlice, type TreeChange } from '@mandor/shell';

/** One change of the tree of docs, on its way to the disk. */
export type DocChange = TreeChange<DocNode>;

export type DocsSlice = FiledSlice<DocNode> & {
    /** The docs of the open workspace in reading order, each with the folders it sits in. */
    docs: FiledDoc[];
    /** The section a followed link asked for, until the page of its doc has gone there. */
    sought: { resource: string; section: string } | null;
    /** Resources whose text was asked for and has not arrived. */
    reading: string[];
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
        ...initialFiledSlice<DocNode>(),
        docs: [],
        reading: [],
        sought: null,
        texts: {},
        folderDescriptions: {},
    };
}
