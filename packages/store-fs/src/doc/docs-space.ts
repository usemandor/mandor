import { assertDocName, type DocNode, DOCS_ORDER_FILE, isDocName } from '@mandor/schema';

import { readFileText } from '../disk/read-file-text.js';
import type { TreeKind, TreeSpace } from '../tree/tree-space.js';
import { titleOfDoc } from './doc-parts.js';

type DocLeaf = Extract<DocNode, { kind: 'doc' }>;

/**
 * A doc that cannot be read stays in the tree, with no title: the others are still there to read,
 * and opening it is what tells why it does not open.
 */
async function docLeaf(file: string, path: string, name: string): Promise<DocLeaf> {
    try {
        return { kind: 'doc', path, name, title: titleOfDoc(await readFileText(file), name) };
    } catch {
        return { kind: 'doc', path, name, title: '' };
    }
}

/** The notes of a workspace: markdown files, each told by its file name, and their folders. */
const DOCS: TreeKind<DocLeaf> = {
    dir: 'docs',
    orderFile: DOCS_ORDER_FILE,
    isFile: isDocName,
    assertFile: assertDocName,
    claimed: ({ name }) => name,
    leaf: docLeaf,
};

export function docsSpace(root: string, workspaceId: string): TreeSpace<DocLeaf> {
    return { kind: DOCS, root, workspaceId };
}
