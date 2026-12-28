import { createTreeFolder, makeTreeFolder, type NewTreeFolder } from '../tree/tree-folder.js';
import { docsSpace } from './docs-space.js';

/** The directory and name of a new folder, not yet told to the order of its parent. */
export function makeDocFolder(
    root: string,
    workspaceId: string,
    parent: string,
    folder: NewTreeFolder,
): Promise<string> {
    return makeTreeFolder(docsSpace(root, workspaceId), parent, folder);
}

/** Makes an empty folder of docs under `parent` and answers with the path it took. */
export function createDocFolder(
    root: string,
    workspaceId: string,
    parent: string,
    folder: NewTreeFolder,
): Promise<string> {
    return createTreeFolder(docsSpace(root, workspaceId), parent, folder);
}
