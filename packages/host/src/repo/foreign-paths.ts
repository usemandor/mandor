import { trackedUnder } from '@mandor/git';
import { isWriteTemporary, readTextOrNull, repoRelative } from '@mandor/store-fs';
import { readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';

import { diskHolds, notedOnDisk, notedUnder } from './known-texts.js';
import { isChangedSinceLanded, isLanded } from './landed-folders.js';

/** What stands at a path of a batch now. */
type Found = 'file' | 'folder' | 'nothing';

/**
 * Whether the disk holds something main has not noted. A path nobody has read and that
 * is not there stays quiet — nothing can have been missed — unless an import brought it, and a
 * path that cannot be read as text (a folder) is left out: its files report themselves.
 */
export async function isForeign(root: string, path: string): Promise<boolean> {
    if (notedOnDisk(root, path) === undefined && isLanded(root, path)) {
        return isChangedSinceLanded(root, path);
    }

    const text = await readTextOrNull(join(root, path)).catch(() => undefined);

    return text !== undefined && !diskHolds(root, path, text);
}

async function foundAt(root: string, path: string): Promise<Found> {
    const found = await stat(join(root, path)).catch(() => null);

    if (found === null) {
        return 'nothing';
    }

    return found.isDirectory() ? 'folder' : 'file';
}

async function filesIn(root: string, folder: string): Promise<string[]> {
    const entries = await readdir(join(root, folder), { recursive: true, withFileTypes: true });

    return entries
        .filter((entry) => entry.isFile())
        .map((entry) => repoRelative(root, join(entry.parentPath, entry.name)))
        .sort();
}

/**
 * The files that stood at or under paths that are gone: the ones main noted there, and the ones
 * the history holds, which covers those nobody ever read. One noted as gone was told already, or
 * the app took it away itself.
 */
async function wentFrom(root: string, gone: readonly string[]): Promise<string[]> {
    const held = await trackedUnder(root, gone).catch(() => []);
    const all = new Set([...notedUnder(root, gone), ...held]);

    return [...all].filter((path) => notedOnDisk(root, path) !== null);
}

/** What the folders nobody had hold: where a folder that was renamed or moved arrived. */
async function arrivedIn(root: string, folders: readonly string[]): Promise<string[]> {
    const held = await trackedUnder(root, folders).catch(() => []);
    const fresh = folders.filter((folder) => !held.some((file) => file.startsWith(`${folder}/`)));
    const files = await Promise.all(fresh.map((folder) => filesIn(root, folder).catch(() => [])));
    const arrived: string[] = [];

    for (const path of files.flat()) {
        if (!isWriteTemporary(path) && (await isForeign(root, path))) {
            arrived.push(path);
        }
    }

    return arrived;
}

/**
 * The paths of a batch of the watcher that somebody else wrote or took away. A folder that went
 * stands for the files that were in it, which some systems do not name one by one, and when
 * something went, a folder nobody had stands for the files it arrived with. So does one of
 * `arrivals`, the folders the watcher saw appear. Only a batch in which something is gone or a
 * folder arrived asks git: what it costs does not grow with the number of its events.
 */
export async function foreignPaths(
    root: string,
    paths: readonly string[],
    arrivals: readonly string[] = [],
): Promise<string[]> {
    const foreign: string[] = [];
    const at: Record<Found, string[]> = { file: [], folder: [], nothing: [] };

    for (const path of new Set(paths.filter((each) => !isWriteTemporary(each)))) {
        at[await foundAt(root, path)].push(path);

        if (await isForeign(root, path)) {
            foreign.push(path);
        }
    }

    // One noted as gone was told already, or the app took it away itself.
    const gone = at.nothing.filter((path) => notedOnDisk(root, path) !== null);
    const went = gone.length === 0 ? [] : await wentFrom(root, gone);
    const came =
        went.length === 0 ? at.folder.filter((path) => arrivals.includes(path)) : at.folder;
    const arrived = came.length === 0 ? [] : await arrivedIn(root, came);

    return [...new Set([...foreign, ...went, ...arrived])];
}
