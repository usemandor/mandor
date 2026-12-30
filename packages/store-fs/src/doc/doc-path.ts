import {
    folderOfTreeFile,
    posixRelative,
    treeDir,
    treeFile,
    treeFileAt,
    treeFolderDir,
    treeLevelFile,
    treePlaces,
} from '../tree/tree-path.js';
import { docsSpace } from './docs-space.js';

/** Where the notes of a workspace live. */
export function docsDir(root: string, workspaceId: string): string {
    return treeDir(docsSpace(root, workspaceId));
}

/** The directory of a folder of docs, by the ids of its path; empty is the top. */
export function docFolderDir(root: string, workspaceId: string, folder: string): string {
    return treeFolderDir(docsSpace(root, workspaceId), folder);
}

/** The file that keeps the order of a level: `docs.yaml` at the top, `folder.yaml` in a folder. */
export function docLevelFile(root: string, workspaceId: string, folder: string): string {
    return treeLevelFile(docsSpace(root, workspaceId), folder);
}

/** The file at a path of the tree: folder ids and the doc's name. */
export function docFileAt(root: string, workspaceId: string, path: string): string {
    return treeFileAt(docsSpace(root, workspaceId), path);
}

/** Where the file of a doc is, at the top or in whichever folder holds it. */
export function docFile(root: string, workspaceId: string, name: string): string {
    return treeFile(docsSpace(root, workspaceId), name);
}

/**
 * Where the doc sits inside the repo, spelled the way git spells a pathspec: relative to the
 * root and with forward slashes on every platform. Git is the only reader of this form, and it
 * is asked about a file by the path the history has, not by the path the machine has.
 */
export function docRepoPath(root: string, workspaceId: string, name: string): string {
    return posixRelative(root, docFile(root, workspaceId, name));
}

/** The folder that holds a doc now, by the ids of its path; empty is the top. */
export function folderOfDoc(root: string, workspaceId: string, name: string): string {
    return folderOfTreeFile(docsSpace(root, workspaceId), name);
}

/** The pathspecs of what a change of the tree of docs rewrites or moves: folders and order files. */
export function docPlaces(root: string, workspaceId: string, ...paths: string[]): string[] {
    return treePlaces(docsSpace(root, workspaceId), ...paths);
}
