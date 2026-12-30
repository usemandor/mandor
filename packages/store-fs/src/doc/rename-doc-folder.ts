import { renameTreeFolder } from '../tree/tree-folder.js';
import { docsSpace } from './docs-space.js';

/** Gives a folder of docs another name. Its id, and so its path, stays. */
export function renameDocFolder(
    root: string,
    workspaceId: string,
    path: string,
    name: string,
): Promise<void> {
    return renameTreeFolder(docsSpace(root, workspaceId), path, name);
}
