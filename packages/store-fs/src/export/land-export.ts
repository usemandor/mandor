import { randomUUID } from 'node:crypto';
import { lstat, mkdir, readdir, rm } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';

import { writeStagedFile } from '../disk/atomic-write.js';
import { FOLDER_ATTEMPTS, renameWithRetry } from '../disk/rename-with-retry.js';
import { ExportPathError } from './export-path-error.js';

/** Where an export lands. */
export type ExportPlace =
    | { kind: 'file'; path: string }
    /** `folder` was chosen by the person; `name` is the folder of its own born inside it. */
    | { kind: 'folder'; folder: string; name: string };

/** An antivirus may still be reading what was written: each retry waits longer than the last. */
const STAGING_REMOVAL = { recursive: true, force: true, maxRetries: 5 } as const;

/** One file of an export: its path inside the export, and its text. */
type ExportEntry = { path: string; text: string };

/**
 * Writes the files as they arrive and answers where they ended up. Everything is written beside
 * the destination, on its disk, and renamed into place at the end: cut or failed, nothing is
 * left, and what was at the destination is still there.
 */
export async function landExport(
    place: ExportPlace,
    files: AsyncIterable<ExportEntry>,
    signal: AbortSignal,
): Promise<string> {
    const parent = 'path' in place ? dirname(place.path) : place.folder;
    const staging = join(parent, `.mandor-export-${randomUUID()}`);

    if (!('path' in place)) {
        assertName(place.name);
    }

    signal.throwIfAborted();
    await mkdir(staging);

    try {
        return 'path' in place
            ? await landFile(place.path, staging, files, signal)
            : await landFolder(place, staging, files, signal);
    } finally {
        // Empty or left behind, it says nothing of how the export went: that is already known.
        await rm(staging, STAGING_REMOVAL).catch(() => undefined);
    }
}

/** One file keeps the name asked for and takes the place of the one that had it. */
async function landFile(
    path: string,
    staging: string,
    files: AsyncIterable<ExportEntry>,
    signal: AbortSignal,
): Promise<string> {
    const name = basename(path);

    await writeStaged(staging, onlyOne(files, name), signal, true);
    await renameWithRetry(join(staging, name), path);

    return path;
}

async function* onlyOne(
    files: AsyncIterable<ExportEntry>,
    name: string,
): AsyncIterable<ExportEntry> {
    let seen = 0;

    for await (const { text } of files) {
        seen += 1;

        if (seen > 1) {
            break;
        }

        yield { path: name, text };
    }

    if (seen !== 1) {
        throw new Error('an export of one file takes one file, no more and no less');
    }
}

/** A folder never takes the place of another: a taken name gets a number. */
async function landFolder(
    { folder, name }: { folder: string; name: string },
    staging: string,
    files: AsyncIterable<ExportEntry>,
    signal: AbortSignal,
): Promise<string> {
    await writeStaged(staging, files, signal, false);

    const source = await rootOf(staging);
    const target = await freeFolder(folder, name);

    signal.throwIfAborted();
    await renameWithRetry(source, target, FOLDER_ATTEMPTS);

    return target;
}

/** `flush` waits for the disk, which is worth it for the one file that replaces another. */
async function writeStaged(
    staging: string,
    files: AsyncIterable<ExportEntry>,
    signal: AbortSignal,
    flush: boolean,
): Promise<void> {
    for await (const { path, text } of files) {
        const target = insideOf(staging, path);

        signal.throwIfAborted();
        await mkdir(dirname(target), { recursive: true });
        await writeStagedFile(target, text, flush);
    }

    signal.throwIfAborted();
}

/** A path of a document, on disk: relative, and never out of the folder it is written in. */
function insideOf(folder: string, path: string): string {
    const segments = path.split(/[\\/]/u);
    const outside = segments.some((segment) => ['', '.', '..'].includes(segment));

    if (outside || /^[a-z]:/iu.test(path)) {
        throw new ExportPathError(path);
    }

    return join(folder, ...segments);
}

function assertName(name: string): void {
    if (/[\\/]/u.test(name) || ['', '.', '..'].includes(name)) {
        throw new ExportPathError(name);
    }
}

/** The one folder every file hangs from is not repeated inside the folder of the export. */
async function rootOf(staging: string): Promise<string> {
    const [only, ...others] = await readdir(staging, { withFileTypes: true });
    const shared = only !== undefined && others.length === 0 && only.isDirectory();

    return shared ? join(staging, only.name) : staging;
}

/** The first of `name`, `name 2`, `name 3`… that nothing has, asked right before renaming. */
async function freeFolder(folder: string, name: string): Promise<string> {
    let target = join(folder, name);

    for (let number = 2; await isTaken(target); number += 1) {
        target = join(folder, `${name} ${String(number)}`);
    }

    return target;
}

async function isTaken(path: string): Promise<boolean> {
    try {
        await lstat(path);

        return true;
    } catch (error) {
        if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
            return false;
        }

        throw error;
    }
}
