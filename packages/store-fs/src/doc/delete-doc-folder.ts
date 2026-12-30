import { deleteTreeFolder } from '../tree/tree-folder.js';
import { docsSpace } from './docs-space.js';

/** Removes a folder of docs with everything in it. */
export function deleteDocFolder(root: string, workspaceId: string, path: string): Promise<void> {
    return deleteTreeFolder(docsSpace(root, workspaceId), path);
}
