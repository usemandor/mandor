import { lstatSync, readdirSync, realpathSync, type Dirent } from 'node:fs';
import { basename, join, relative, sep } from 'node:path';

import { docPlace, segmentsOf } from '@mandor/schema';

import { FOLDER_FILE } from '../collection/collection-path.js';
import { workspaceDir } from '../workspace/workspace-path.js';
import { inClaimOrder, isTreeFolder } from './tree-entries.js';
import type { TreeSpace } from './tree-space.js';

/** What git uses, whatever the machine uses. */
const POSIX_SEPARATOR = '/';

/** The top directory of a tree. */
export function treeDir({ kind, root, workspaceId }: TreeSpace): string {
    return join(workspaceDir(root, workspaceId), kind.dir);
}

/**
 * The directory of a folder, by the ids of its path; empty is the top. `segmentsOf` is the
 * path-traversal gate: it runs before `join`.
 */
export function treeFolderDir(space: TreeSpace, folder: string): string {
    const top = treeDir(space);

    return folder === '' ? top : join(top, ...segmentsOf(folder));
}

/** The file that keeps the order of a level: the one of the kind at the top, else `folder.yaml`. */
export function treeLevelFile(space: TreeSpace, folder: string): string {
    const name = folder === '' ? space.kind.orderFile : FOLDER_FILE;

    return join(treeFolderDir(space, folder), name);
}

/** The file at a path of the tree: folder ids and the file name, each checked before `join`. */
export function treeFileAt(space: TreeSpace, path: string): string {
    const { parent, key } = docPlace(path);

    space.kind.assertFile(key);

    return join(treeFolderDir(space, parent), key);
}

/**
 * Whether a file is there under that very name. Windows and macOS find `Order` for `order`: taken
 * for it, what is written to one would land on the other.
 */
function isPlainFile(path: string): boolean {
    try {
        const stored = basename(realpathSync.native(path));

        return lstatSync(path).isFile() && stored.normalize() === basename(path).normalize();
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
    const folders = entriesBelow(dir).filter(isTreeFolder);

    for (const folder of inClaimOrder(folders, (each) => each.name)) {
        const path = join(dir, folder.name, name);
        const found = isPlainFile(path) ? path : fileBelow(join(dir, folder.name), name);

        if (found !== undefined) {
            return found;
        }
    }

    return undefined;
}

/**
 * Where a file is: at the top, or in whichever folder holds it. One that is nowhere yet is at
 * the top. The name comes from a list or from a link, so it is checked before `join`.
 */
export function treeFile(space: TreeSpace, fileName: string): string {
    space.kind.assertFile(fileName);

    const top = treeDir(space);
    const direct = join(top, fileName);

    return isPlainFile(direct) ? direct : (fileBelow(top, fileName) ?? direct);
}

/** A path relative to another, spelled the way git spells a pathspec on every platform. */
export function posixRelative(from: string, path: string): string {
    return relative(from, path).split(sep).join(POSIX_SEPARATOR);
}

/** The folder that holds a file now, by the ids of its path; empty is the top. */
export function folderOfTreeFile(space: TreeSpace, fileName: string): string {
    return posixRelative(treeDir(space), treeFile(space, fileName))
        .split(POSIX_SEPARATOR)
        .slice(0, -1)
        .join(POSIX_SEPARATOR);
}

/** The pathspecs of what a change of the tree rewrites or moves: folders and order files. */
export function treePlaces(space: TreeSpace, ...paths: string[]): string[] {
    const top = treeDir(space);

    return [...new Set(paths.map((path) => posixRelative(space.root, join(top, path))))];
}
