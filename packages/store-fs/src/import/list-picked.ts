import type { Dirent, Stats } from 'node:fs';
import { readdir, stat } from 'node:fs/promises';
import { basename, join, parse, resolve } from 'node:path';

import type { ListedFile } from '@mandor/interop-core';

import { SKIPPED } from './read-picked.js';

/** A file of what was picked, not opened. `absolute` is for main alone. */
export type PickedFile = ListedFile & { chosen: boolean; absolute: string };

/** How a folder is listed: a test makes one that cannot be opened. */
export type ListFolder = (folder: string) => Promise<Dirent[]>;

type Walk = { signal: AbortSignal; list: ListFolder; found: PickedFile[]; names: Set<string> };

function openFolder(folder: string): Promise<Dirent[]> {
    return readdir(folder, { withFileTypes: true });
}

/** A path that cannot be looked at answers with nothing: whoever reads it says why. */
async function lookAt(path: string): Promise<Stats | undefined> {
    try {
        return await stat(path);
    } catch {
        return undefined;
    }
}

/**
 * The name the files of a picked folder start with. Two folders of one name are two folders, so
 * the later one is told apart, or their files would read as one.
 */
function folderName(path: string, names: Set<string>): string {
    const own = basename(path) || parse(path).root.replace(/[^\p{L}\p{N}]/gu, '') || 'root';
    let name = own;

    for (let count = 2; names.has(name); count += 1) {
        name = `${own} (${String(count)})`;
    }

    names.add(name);

    return name;
}

/** A file or folder that could not be looked into: it is picked, so that it gets an answer. */
function unread(path: string, absolute: string): PickedFile {
    return { path, absolute, bytes: 0, chosen: true };
}

async function walkEntry(absolute: string, path: string, entry: Dirent, walk: Walk): Promise<void> {
    if (entry.isDirectory()) {
        await walkFolder(absolute, path, walk);

        return;
    }

    if (!entry.isFile()) {
        return;
    }

    const info = await lookAt(absolute);

    walk.found.push(
        info === undefined
            ? unread(path, absolute)
            : { path, absolute, bytes: info.size, chosen: false },
    );
}

async function walkFolder(folder: string, inside: string, walk: Walk): Promise<void> {
    let entries: Dirent[];

    try {
        entries = await walk.list(folder);
    } catch {
        walk.found.push(unread(inside, folder));

        return;
    }

    for (const entry of entries.filter((each) => !SKIPPED.has(each.name))) {
        walk.signal.throwIfAborted();
        await walkEntry(join(folder, entry.name), `${inside}/${entry.name}`, entry, walk);
    }
}

/** A path the user picked is taken as it is: the dialog of the system already resolved it. */
async function walkPicked(path: string, walk: Walk): Promise<void> {
    const info = await lookAt(path);

    walk.signal.throwIfAborted();

    if (info?.isDirectory() === true) {
        await walkFolder(path, folderName(path, walk.names), walk);

        return;
    }

    walk.found.push({ path: basename(path), absolute: path, bytes: info?.size ?? 0, chosen: true });
}

/**
 * Lists what the user picked without opening a file: a file is one, named by its own name; a
 * folder is all it holds, each named by the folder and its path inside it with forward slashes.
 * It leaves out what a read leaves out and follows no link, as `readPicked` does. A folder that
 * cannot be opened is listed as one unread file, and the rest goes on. The order is by path.
 */
export async function listPicked(
    paths: readonly string[],
    signal: AbortSignal,
    list: ListFolder = openFolder,
): Promise<PickedFile[]> {
    const walk: Walk = { signal, list, found: [], names: new Set() };

    for (const path of [...new Set(paths.map((each) => resolve(each)))].toSorted()) {
        await walkPicked(path, walk);
    }

    return walk.found.toSorted(
        (left, right) => Number(left.path > right.path) - Number(left.path < right.path),
    );
}
