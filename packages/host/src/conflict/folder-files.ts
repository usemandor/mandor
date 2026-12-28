import { mkdir } from 'node:fs/promises';
import { basename, dirname, join, posix } from 'node:path';

import {
    atomicWrite,
    COLLECTION_DEFINITION_FILE,
    conflictId,
    fileExists,
    FOLDER_FILE,
    folderHoldsWork,
    listConflicts,
    removeRepoFile,
} from '@mandor/store-fs';

const NAMES = [COLLECTION_DEFINITION_FILE, FOLDER_FILE];

/** The files that give the folders of the trees their names, as git is asked for them. */
export const FOLDER_FILE_PATHSPECS = [
    ...NAMES.map((name) => `:(glob)workspaces/*/collections/**/${name}`),
    `:(glob)workspaces/*/docs/**/${FOLDER_FILE}`,
    `:(glob)workspaces/*/models/**/${FOLDER_FILE}`,
];

export function isFolderFile(path: string): boolean {
    return NAMES.includes(basename(path));
}

/** Of `files`, the ones that name a folder `path` sits in. */
export function foldersAbove(
    files: ReadonlyMap<string, string>,
    path: string,
): Record<string, string> {
    const above = [...files].filter(
        ([file]) => file !== path && path.startsWith(`${posix.dirname(file)}/`),
    );

    return Object.fromEntries(above);
}

/**
 * Writes back the folder files that are gone while their folder still holds something: what one
 * side kept under a folder the other deleted keeps its name. Answers the ones written.
 */
export async function restoreFolderFiles(
    root: string,
    files: Iterable<[string, string]>,
): Promise<string[]> {
    const restored: string[] = [];

    for (const [path, text] of files) {
        const file = join(root, path);

        if (!(await fileExists(file)) && (await folderHoldsWork(root, path))) {
            await mkdir(dirname(file), { recursive: true });
            await atomicWrite(file, text);
            restored.push(path);
        }
    }

    return restored;
}

function depthOf(path: string): number {
    return path.split('/').length;
}

/**
 * Removes, deepest first, the folder files whose folder holds nothing else now. One with its own
 * question open waits for the answer.
 */
export async function removeBareFolders(root: string, files: readonly string[]): Promise<void> {
    const { conflicts } = await listConflicts(root);
    const asked = new Set(conflicts.map((each) => each.id));
    const deepestFirst = [...files].sort((one, other) => depthOf(other) - depthOf(one));

    for (const path of deepestFirst) {
        if (!asked.has(conflictId(path)) && !(await folderHoldsWork(root, path))) {
            await removeRepoFile(root, path);
        }
    }
}
