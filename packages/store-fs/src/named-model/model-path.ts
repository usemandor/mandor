import {
    folderOfTreeFile,
    posixRelative,
    treeFile,
    treeLevelFile,
    treePlaces,
} from '../tree/tree-path.js';
import { type Component, componentFileName } from './component.js';
import { modelsSpace } from './models-space.js';

/** The file of a model or a response, in whichever folder holds it. */
export function componentFile(root: string, workspaceId: string, component: Component): string {
    return treeFile(modelsSpace(root, workspaceId), componentFileName(component));
}

/** The file of a model or a response as the history spells it: from the repo, forward slashes. */
export function componentRepoPath(root: string, workspaceId: string, component: Component): string {
    return posixRelative(root, componentFile(root, workspaceId, component));
}

/** The folder that holds it now, by the ids of its path; empty is the top. */
export function folderOfComponent(root: string, workspaceId: string, component: Component): string {
    return folderOfTreeFile(modelsSpace(root, workspaceId), componentFileName(component));
}

/** The file that keeps the order of a level: `models.yaml` at the top, `folder.yaml` in a folder. */
export function modelLevelFile(root: string, workspaceId: string, folder: string): string {
    return treeLevelFile(modelsSpace(root, workspaceId), folder);
}

/** The pathspecs of what a change of the tree of models rewrites or moves. */
export function modelPlaces(root: string, workspaceId: string, ...paths: string[]): string[] {
    return treePlaces(modelsSpace(root, workspaceId), ...paths);
}
