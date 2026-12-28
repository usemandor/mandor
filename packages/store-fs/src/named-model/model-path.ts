import { modelFileName } from '@mandor/schema';

import {
    folderOfTreeFile,
    posixRelative,
    treeFile,
    treeLevelFile,
    treePlaces,
} from '../tree/tree-path.js';
import { modelsSpace } from './models-space.js';

/** The file of a model, in whichever folder holds it. */
export function modelFile(root: string, workspaceId: string, name: string): string {
    return treeFile(modelsSpace(root, workspaceId), modelFileName(name));
}

/** The file of a model, as the history spells it: from the repo, with forward slashes. */
export function modelRepoPath(root: string, workspaceId: string, name: string): string {
    return posixRelative(root, modelFile(root, workspaceId, name));
}

/** The folder that holds a model now, by the ids of its path; empty is the top. */
export function folderOfModel(root: string, workspaceId: string, name: string): string {
    return folderOfTreeFile(modelsSpace(root, workspaceId), modelFileName(name));
}

/** The file that keeps the order of a level: `models.yaml` at the top, `folder.yaml` in a folder. */
export function modelLevelFile(root: string, workspaceId: string, folder: string): string {
    return treeLevelFile(modelsSpace(root, workspaceId), folder);
}

/** The pathspecs of what a change of the tree of models rewrites or moves. */
export function modelPlaces(root: string, workspaceId: string, ...paths: string[]): string[] {
    return treePlaces(modelsSpace(root, workspaceId), ...paths);
}
