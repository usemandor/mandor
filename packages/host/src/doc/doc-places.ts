import { childPath } from '@mandor/schema';
import { docLevelFile, docPlaces, repoRelative, workspaceFile } from '@mandor/store-fs';

import { nameOnDisk } from '../repo/name-on-disk.js';

/** The pathspec of the file that keeps the order of a level of the docs. */
export function levelPlace(root: string, workspaceId: string, folder: string): string {
    return repoRelative(root, docLevelFile(root, workspaceId, folder));
}

/** The pathspec of a line of the tree of docs, whether it is there yet or not. */
export function linePlace(root: string, workspaceId: string, folder: string, key: string): string {
    return docPlaces(root, workspaceId, childPath(folder, key)).join('');
}

/** The name of a folder as the history reads it: the top goes by its workspace. */
export function holderName(root: string, workspaceId: string, folder: string): Promise<string> {
    const file =
        folder === ''
            ? repoRelative(root, workspaceFile(root, workspaceId))
            : levelPlace(root, workspaceId, folder);

    return nameOnDisk(root, file);
}
