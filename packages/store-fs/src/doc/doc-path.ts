import { lstatSync, readdirSync, type Dirent } from 'node:fs';
import { join, relative, sep } from 'node:path';

import { assertDocName, DOCS_ORDER_FILE, docPlace, segmentsOf } from '@mandor/schema';

import { FOLDER_FILE } from '../collection/collection-path.js';
import { workspaceDir } from '../workspace/workspace-path.js';
import { inClaimOrder, isDocFolder } from './doc-entries.js';

const DOCS_DIR = 'docs';

/** What git uses, whatever the machine uses. */
const POSIX_SEPARATOR = '/';

/** Where the notes of a workspace live: markdown files and their folders. */
export function docsDir(root: string, workspaceId: string): string {
    return join(workspaceDir(root, workspaceId), DOCS_DIR);
}

/**
 * The directory of a folder of docs, by the ids of its path; empty is the top. `segmentsOf` is the
 * path-traversal gate: it runs before `join`.
 */
export function docFolderDir(root: string, workspaceId: string, folder: string): string {
    const top = docsDir(root, workspaceId);

    return folder === '' ? top : join(top, ...segmentsOf(folder));
}

/** The file that keeps the order of a level: `docs.yaml` at the top, `folder.yaml` in a folder. */
export function docLevelFile(root: string, workspaceId: string, folder: string): string {
    const name = folder === '' ? DOCS_ORDER_FILE : FOLDER_FILE;

    return join(docFolderDir(root, workspaceId, folder), name);
}

/** The file at a path of the tree: folder ids and the doc's name, each checked before `join`. */
export function docFileAt(root: string, workspaceId: string, path: string): string {
    const { parent, key } = docPlace(path);

    assertDocName(key);

    return join(docFolderDir(root, workspaceId, parent), key);
}

/**
 * Where the file of a doc is: at the top, or in whichever folder holds it, since a doc is told by
 * its name wherever it sits. One that is nowhere yet is at the top. The name comes from a list or
 * from a link, so it is checked before `join`.
 */
export function docFile(root: string, workspaceId: string, name: string): string {
    assertDocName(name);

    const top = docsDir(root, workspaceId);
    const direct = join(top, name);

    return isPlainFile(direct) ? direct : (fileBelow(top, name) ?? direct);
}

function isPlainFile(path: string): boolean {
    try {
        return lstatSync(path).isFile();
    } catch {
        return false;
    }
}

function entriesBelow(dir: string): Dirent[] {
    try {
        return readdirSync(dir, { withFileTypes: true });
    } catch {
        return [];
    }
}

/**
 * The file with that name in a folder of `dir`, at any depth, in the order folders claim a name,
 * which is what the tree marks its copies by. Links are not followed.
 */
function fileBelow(dir: string, name: string): string | undefined {
    for (const folder of inClaimOrder(entriesBelow(dir).filter(isDocFolder), (each) => each.name)) {
        const path = join(dir, folder.name, name);
        const found = isPlainFile(path) ? path : fileBelow(join(dir, folder.name), name);

        if (found !== undefined) {
            return found;
        }
    }

    return undefined;
}

function inRepo(root: string, path: string): string {
    return relative(root, path).split(sep).join(POSIX_SEPARATOR);
}

/**
 * Where the doc sits inside the repo, spelled the way git spells a pathspec: relative to the
 * root and with forward slashes on every platform. Git is the only reader of this form, and it
 * is asked about a file by the path the history has, not by the path the machine has.
 */
export function docRepoPath(root: string, workspaceId: string, name: string): string {
    return inRepo(root, docFile(root, workspaceId, name));
}

/** The folder that holds a doc now, by the ids of its path; empty is the top. */
export function folderOfDoc(root: string, workspaceId: string, name: string): string {
    const top = docsDir(root, workspaceId);

    return inRepo(top, docFile(root, workspaceId, name))
        .split(POSIX_SEPARATOR)
        .slice(0, -1)
        .join('/');
}

/** The pathspecs of what a change of the tree of docs rewrites or moves: folders and order files. */
export function docPlaces(root: string, workspaceId: string, ...paths: string[]): string[] {
    return [...new Set(paths.map((path) => inRepo(root, join(docsDir(root, workspaceId), path))))];
}
