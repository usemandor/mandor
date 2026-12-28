import type { Dirent } from 'node:fs';
import { join } from 'node:path';

import { SEGMENT } from '@mandor/schema';

import { entriesOrNone } from '../disk/directory-entries.js';

/** A folder of a tree: its name is an id. A link to a folder is not one. */
export function isTreeFolder(entry: Dirent): boolean {
    return entry.isDirectory() && SEGMENT.test(entry.name);
}

/**
 * The folders of a level in the order they claim a file name two of them hold: by id, which no
 * title and no saved order changes. A level's own files come before any of its folders.
 */
export function inClaimOrder<Entry>(entries: readonly Entry[], idOf: (entry: Entry) => string) {
    return entries.toSorted((one, other) => (idOf(one) < idOf(other) ? -1 : 1));
}

/**
 * The files and the folders of one directory of a tree, read from the names alone. Anything the
 * reader would refuse —a directory named like a file, a link— is left out.
 */
export async function treeEntries(
    dir: string,
    isFile: (fileName: string) => boolean,
): Promise<{ files: string[]; folders: string[] }> {
    const entries = await entriesOrNone(dir);

    return {
        files: entries
            .filter((entry) => entry.isFile() && isFile(entry.name))
            .map((entry) => entry.name),
        folders: entries.filter(isTreeFolder).map((entry) => entry.name),
    };
}

/** The file names at and below a directory: no file is opened. */
export async function treeFileNames(
    dir: string,
    isFile: (fileName: string) => boolean,
): Promise<string[]> {
    const { files, folders } = await treeEntries(dir, isFile);
    const nested = await Promise.all(
        folders.map((folder) => treeFileNames(join(dir, folder), isFile)),
    );

    return [...files, ...nested.flat()];
}
