import { createTreeFolder, type NewTreeFolder } from '../tree/tree-folder.js';
import { docsSpace } from './docs-space.js';

/** Makes an empty folder of docs under `parent` and answers with the path it took. */
export function createDocFolder(
    root: string,
    workspaceId: string,
    parent: string,
    folder: NewTreeFolder,
): Promise<string> {
    return createTreeFolder(docsSpace(root, workspaceId), parent, folder);
}
