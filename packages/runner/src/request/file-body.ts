import { type FileHandle, open, readFile, stat } from 'node:fs/promises';
import type { Stats } from 'node:fs';
import { win32 } from 'node:path';

import type { SendBody } from '@mandor/transport-sync';

import { SPILL_BYTES } from './body-limits.js';
import { RepoFileError } from './repo-file-error.js';

/** A file is read a piece of this size at a time: what a send holds of it, however big it is. */
const PIECE_BYTES = 256 * 1024;

/** The file as it was found: where it is, the name it is told by, and what told it apart. */
type Seen = { path: string; name: string; stats: Stats };

function changed({ name }: Seen, how: string): RepoFileError {
    return new RepoFileError(
        `the file of the body ${how} while it was sent: ${win32.basename(name)}`,
    );
}

function sameFile(now: Stats, then: Stats): boolean {
    return now.size === then.size && now.mtimeMs === then.mtimeMs && now.ino === then.ino;
}

async function* piecesOf(file: FileHandle): AsyncGenerator<Uint8Array> {
    for (;;) {
        const { bytesRead, buffer } = await file.read(new Uint8Array(PIECE_BYTES), 0, PIECE_BYTES);

        if (bytesRead === 0) {
            return;
        }

        yield buffer.subarray(0, bytesRead);
    }
}

async function stillThere(seen: Seen, read: number): Promise<void> {
    const now = await stat(seen.path).catch(() => {
        throw changed(seen, 'was removed');
    });

    if (read !== seen.stats.size || !sameFile(now, seen.stats)) {
        throw changed(seen, 'changed');
    }
}

/**
 * The pieces of the file, each held back until the next is read: the last one leaves only once
 * the file proved to be the same, so a server never gets a whole body made of two files.
 */
async function* checkedPieces(file: FileHandle, seen: Seen): AsyncGenerator<Uint8Array> {
    const held: Uint8Array[] = [];
    let read = 0;

    for await (const piece of piecesOf(file)) {
        read += piece.byteLength;

        if (read > seen.stats.size) {
            throw changed(seen, 'changed');
        }

        yield* held.splice(0, 1, piece);
    }

    await stillThere(seen, read);
    yield* held;
}

async function* fileChunks(seen: Seen): AsyncGenerator<Uint8Array> {
    const file = await open(seen.path, 'r').catch(() => {
        throw changed(seen, 'was removed');
    });

    try {
        // What is read now is the file that passed the checks, not another put in its place.
        if (!sameFile(await file.stat(), seen.stats)) {
            throw changed(seen, 'changed');
        }

        yield* checkedPieces(file, seen);
    } finally {
        await file.close();
    }
}

/**
 * The body a file makes: a small one is read now, a bigger one while it goes out. It is opened
 * either way, so one that cannot be read fails before anything is sent.
 */
export async function fileBody(path: string, name: string): Promise<SendBody> {
    const file = await open(path, 'r');

    try {
        const stats = await file.stat();

        if (stats.isFile() && stats.size > SPILL_BYTES) {
            const seen = { path, name, stats };

            return { byteLength: stats.size, chunks: () => fileChunks(seen) };
        }

        return await readFile(file);
    } finally {
        await file.close();
    }
}
