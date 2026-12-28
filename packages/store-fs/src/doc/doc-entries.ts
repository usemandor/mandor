import type { Dirent } from 'node:fs';

import { isDocName, SEGMENT } from '@mandor/schema';

import { entriesOrNone } from '../disk/directory-entries.js';

/** A folder of docs: its name is an id. A link to a folder is not one. */
export function isDocFolder(entry: Dirent): boolean {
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
 * The files that open as a doc and the folders of one directory, read from the names alone.
 * Anything the reader would refuse —a directory ending in `.md`, a link, a name with a separator
 * in it— is left out.
 */
export async function docEntries(dir: string): Promise<{ docs: string[]; folders: string[] }> {
    const entries = await entriesOrNone(dir);

    return {
        docs: entries
            .filter((entry) => entry.isFile() && isDocName(entry.name))
            .map((entry) => entry.name),
        folders: entries.filter(isDocFolder).map((entry) => entry.name),
    };
}
