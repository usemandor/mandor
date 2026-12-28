import { isDocName } from '@mandor/schema';

import { treeFileNames } from '../tree/tree-entries.js';
import { docsDir } from './doc-path.js';

/**
 * The names of the docs of a workspace, wherever they sit, told by what its folders list: no
 * file is opened. Two files of one name are one doc.
 */
export async function docNames(root: string, workspaceId: string): Promise<string[]> {
    return [...new Set(await treeFileNames(docsDir(root, workspaceId), isDocName))];
}
