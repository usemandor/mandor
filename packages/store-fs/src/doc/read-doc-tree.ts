import type { DocNode } from '@mandor/schema';

import { readFolderTree } from '../tree/read-tree.js';
import { docsSpace } from './docs-space.js';

/** The docs of a workspace with their folders, each level in its order. */
export function readDocTree(root: string, workspaceId: string): Promise<DocNode[]> {
    return readFolderTree(docsSpace(root, workspaceId));
}
