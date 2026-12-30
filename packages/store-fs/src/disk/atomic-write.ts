import { randomUUID } from 'node:crypto';
import { open, unlink, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import { withOpenFileSlot } from './open-file-slot.js';
import { renameWithRetry } from './rename-with-retry.js';

/** The temporary is a sibling so the rename stays inside one filesystem, where it is atomic. */
const TEMPORARY_SUFFIX = '.tmp';

/**
 * `.<uuid>.tmp`: the name of a temporary, whose uuid no file of a person carries. Builds before
 * this one left `<file>.<uuid>.tmp`, which reads as one too.
 */
const TEMPORARY = /\.[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}\.tmp$/u;

/**
 * Whether a path is the temporary of a write: one a crash left behind, between its bytes and its
 * rename. It was never a file of anyone, and the file it was meant for still holds its bytes.
 */
export function isWriteTemporary(path: string): boolean {
    return TEMPORARY.test(path);
}

/**
 * Replaces a file through a sibling temporary. A reader arriving mid-write sees either the
 * previous bytes or the new ones, never a truncated file, and a crash costs nothing already
 * on disk. Every write in this package goes through here, and each holds one of the open file
 * slots, so writing thousands at once opens no more than the system allows.
 */
export function atomicWrite(path: string, contents: string): Promise<void> {
    return withOpenFileSlot(() => replaced(path, contents));
}

async function replaced(path: string, contents: string): Promise<void> {
    // One temporary per write: two saves of the same file in flight would otherwise write into
    // one temporary at once, and the rename could carry the bytes of both. It does not repeat the
    // name of the file, which may leave no room for anything after it.
    const temporary = join(dirname(path), `.${randomUUID()}${TEMPORARY_SUFFIX}`);

    // The temporary sits inside a tree that syncs: whatever fails, it does not stay behind.
    try {
        await writeThrough(temporary, contents);
        await renameWithRetry(temporary, path);
    } catch (error) {
        await unlink(temporary).catch(() => undefined);

        throw error;
    }
}

/**
 * A file that was not there, written in a single call: the name is claimed and its bytes land
 * with it, and a name already taken is refused; `flush` waits for the disk. In a tree nobody
 * reads until one rename lands it whole, it is all the temporary a file needs.
 */
export async function writeNewFile(path: string, contents: string, flush: boolean): Promise<void> {
    await writeFile(path, contents, { encoding: 'utf8', flag: 'wx', flush });
}

/** `fsync` before the rename, or the rename can land while the bytes are still in cache. */
async function writeThrough(temporary: string, contents: string): Promise<void> {
    const handle = await open(temporary, 'w');

    try {
        await handle.writeFile(contents, 'utf8');
        await handle.sync();
    } finally {
        await handle.close();
    }
}
