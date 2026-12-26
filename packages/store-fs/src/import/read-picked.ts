import type { Dirent } from 'node:fs';
import { open, readdir, stat } from 'node:fs/promises';
import { basename, join } from 'node:path';

import type { InteropFile } from '@mandor/interop-core';
import { MIB_BYTES, resolvePreferenceValues } from '@mandor/schema';

import { PickTooLargeError } from './pick-too-large-error.js';

/** What a folder holds that is never part of what the user means to import. */
export const SKIPPED: ReadonlySet<string> = new Set(['.git', 'node_modules']);

/** Who watches the read: the person can stop it, and hears how many files it has read. */
export type ReadWatch = { signal: AbortSignal; onRead: (files: number) => void };

const NOBODY: ReadWatch = { signal: new AbortController().signal, onRead: () => undefined };

/** How much an import reads: of one file, and of everything picked together. */
export type PickLimits = { fileBytes: number; totalBytes: number };

const SHIPPED = resolvePreferenceValues({});

/**
 * The limits of the settings as Mandor ships them. Past these, a pick is refused before it is
 * read. A capture of a long session runs to tens of mebibytes; a file of gigabytes picked by
 * mistake, or handed over by an agent, would hold the process until the system ran out of memory.
 */
export const PICK_LIMITS: PickLimits = {
    fileBytes: Number(SHIPPED['limits.importFileMb']) * MIB_BYTES,
    totalBytes: Number(SHIPPED['limits.importBatchMb']) * MIB_BYTES,
};

type Reading = ReadWatch & { read: InteropFile[]; limits: PickLimits; bytes: number };

/**
 * Reads what the user picked into files: a file is one, named by its own name; a folder is all
 * it holds, each named by its path inside the folder with forward slashes, so a format sees the
 * same shape on every system. The text is not parsed here: which format reads it is decided
 * later, from the files. However many files were picked are read, one at a time: thousands opened
 * at once run the system out of file handles. A stopped read rejects with the reason of its
 * signal, and a pick past the limits with a `PickTooLargeError`, before the file that crosses them
 * is read.
 */
export async function readPicked(
    paths: readonly string[],
    watch: ReadWatch = NOBODY,
    limits: PickLimits = PICK_LIMITS,
): Promise<InteropFile[]> {
    const reading: Reading = { ...watch, read: [], limits, bytes: 0 };

    for (const path of paths) {
        await readPath(path, reading);
    }

    return reading.read;
}

/** A file already listed: `path` is its name in what was picked, `absolute` where it is. */
type Listed = { path: string; absolute: string };

/** How much of each listed path is the folder all of them share, with its last slash. */
function sharedLength(files: readonly Listed[]): number {
    const [first = '', ...rest] = files.map((file) =>
        file.path.slice(0, file.path.lastIndexOf('/') + 1),
    );
    let shared = first;

    for (const folder of rest) {
        while (!folder.startsWith(shared)) {
            shared = shared.slice(0, shared.lastIndexOf('/', shared.length - 2) + 1);
        }
    }

    return shared.length;
}

/**
 * Reads the files of one listed document, each named by its path under the folder all of them
 * share: a format sees what it would see had that folder, or that one file, been picked. The
 * limits are those of a pick.
 */
export async function readListed(
    files: readonly Listed[],
    limits: PickLimits = PICK_LIMITS,
): Promise<InteropFile[]> {
    const reading: Reading = { ...NOBODY, read: [], limits, bytes: 0 };
    const shared = sharedLength(files);

    for (const file of files) {
        await keepFile(file.path.slice(shared), file.absolute, reading);
    }

    return reading.read;
}

/** A path the user picked is taken as it is: the dialog of the system already resolved it. */
async function readPath(path: string, reading: Reading): Promise<void> {
    const info = await stat(path);

    if (info.isDirectory()) {
        await readFolder(path, '', reading);

        return;
    }

    await keepFile(basename(path), path, reading);
}

async function readFolder(folder: string, inside: string, reading: Reading): Promise<void> {
    const entries = await readdir(join(folder, inside), { withFileTypes: true });
    // Sorted: the disk lists in its own order, and the same folder must read the same everywhere.
    const kept = entries
        .filter((entry) => !SKIPPED.has(entry.name))
        .toSorted((a, b) => a.name.localeCompare(b.name));

    for (const entry of kept) {
        reading.signal.throwIfAborted();
        await readEntry(folder, inside, entry, reading);
    }
}

/**
 * Inside a folder only folders and plain files count. A link is not followed: a folder from
 * somebody else can point at a key of this user, and the import would carry it into a
 * workspace that syncs. A socket, a pipe or a device is no text to read.
 */
async function readEntry(
    folder: string,
    inside: string,
    entry: Dirent,
    reading: Reading,
): Promise<void> {
    const relative = inside === '' ? entry.name : `${inside}/${entry.name}`;

    if (entry.isDirectory()) {
        await readFolder(folder, relative, reading);

        return;
    }

    if (entry.isFile()) {
        await keepFile(relative, join(folder, relative), reading);
    }
}

/** The size is asked of the open file, so what is measured is what is read. */
async function keepFile(path: string, absolute: string, reading: Reading): Promise<void> {
    const { signal, read, onRead, limits } = reading;
    const handle = await open(absolute, 'r');

    try {
        const { size } = await handle.stat();

        reading.bytes += size;

        if (size > limits.fileBytes) {
            throw new PickTooLargeError(path, limits.fileBytes);
        }

        if (reading.bytes > limits.totalBytes) {
            throw new PickTooLargeError(path, limits.totalBytes);
        }

        read.push({ path, text: await handle.readFile({ encoding: 'utf8', signal }) });
    } finally {
        await handle.close();
    }

    onRead(read.length);
}
