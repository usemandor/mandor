import { childPath, modelFileName } from '@mandor/schema';

import { posixRelative, treeFileAt, treeLevelFile } from '../tree/tree-path.js';
import { callingFiles } from './calling-files.js';
import { standingModel } from './standing-model.js';

/**
 * What a rename of a model rewrites or moves, by its path from the repo: the file as it is and as
 * it will be, the order of its level and every schema that calls it. Asked before the rename.
 */
export async function modelRenamePlaces(
    root: string,
    workspaceId: string,
    from: string,
    to: string,
): Promise<string[]> {
    const { space, folder, file } = await standingModel(root, workspaceId, from);
    const named = treeFileAt(space, childPath(folder, modelFileName(to)));
    const calling = await callingFiles(root, workspaceId, [from]);
    const rewritten = calling.filter((each) => each.calls.length > 0).map((each) => each.path);
    const moved = [file, named, treeLevelFile(space, folder)];

    return [...new Set([...moved.map((path) => posixRelative(root, path)), ...rewritten])];
}
