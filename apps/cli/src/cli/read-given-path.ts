import { stat } from 'node:fs/promises';
import { resolve } from 'node:path';

import type { InteropFile } from '@mandor/interop-core';
import { sizeNameOf } from '@mandor/schema';
import { PICK_LIMITS, PickTooLargeError, readPicked } from '@mandor/store-fs';

import { UsageError } from './usage-error.js';

/** The limits of a pick, as a command says them. */
const LIMITS = `${sizeNameOf(PICK_LIMITS.fileBytes)} a file and ${sizeNameOf(PICK_LIMITS.totalBytes)} in all`;

/**
 * What a path written on the command line holds: the file, or all of a folder, as when it is
 * picked in the window. A path that cannot be read is the command written wrong once, and so is
 * one past what a command reads. A cut run stops in the middle of a folder, and ends as cut: with
 * the reason of its signal.
 */
export async function readGivenPath(
    command: string,
    written: string,
    signal: AbortSignal,
): Promise<InteropFile[]> {
    try {
        return await readPicked([resolve(written)], { signal, onRead: () => undefined });
    } catch (error) {
        signal.throwIfAborted();

        if (error instanceof PickTooLargeError) {
            throw new UsageError(`${command} reads up to ${LIMITS}: "${written}" holds more.`);
        }

        throw new UsageError(`${command} cannot read "${written}".`);
    }
}

/** Whether the path names a file and no folder; a path that is not there cannot be read. */
export async function isGivenFile(command: string, written: string): Promise<boolean> {
    try {
        return (await stat(resolve(written))).isFile();
    } catch {
        // A path that cannot even be asked about is one the command cannot read.
        throw new UsageError(`${command} cannot read "${written}".`);
    }
}

/** Refuses a path written on the command line that names no file. */
export async function assertGivenFile(command: string, written: string): Promise<void> {
    if (!(await isGivenFile(command, written))) {
        throw new UsageError(`${command} takes a file, and "${written}" is not one.`);
    }
}

/** The one file a path written on the command line names; a folder is no file, and is not read. */
export async function readGivenFile(
    command: string,
    written: string,
    signal: AbortSignal,
): Promise<InteropFile> {
    await assertGivenFile(command, written);

    const [file] = await readGivenPath(command, written, signal);

    if (file === undefined) {
        throw new UsageError(`${command} cannot read "${written}".`);
    }

    return file;
}
