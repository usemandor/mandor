import { basename, win32 } from 'node:path';

import type { LocalFile } from '@mandor/schema';
import { type GrantPlace, localFileSource } from '@mandor/store-fs';
import type { SendBody } from '@mandor/transport-sync';

import { readMachineFile, readRepoFile } from './repo-file.js';
import { RepoFileError } from './repo-file-error.js';

/** The files a person handed a run beside what the app keeps, as `mandor run --file` does. */
export type GivenFiles = {
    /** The paths of each file field, by its name: one part is sent for each. */
    fields: ReadonlyMap<string, readonly string[]>;
    body?: string | undefined;
};

/** What a caller says of the files of a send: the ones it was handed, and how to get the others. */
export type FileSupply = {
    given?: GivenFiles | undefined;
    /** What the refusal of a field with no file tells the reader to do, where no window does. */
    advice?: string | undefined;
};

/** Where the files a body names are read from: the repo, and what this machine chose for the request. */
export type BodyFilesPlace = GrantPlace & FileSupply & { root: string };

/** A file as a request says it: the field or the body it is of, and what it names. */
export type SentFile = {
    /** A path an older workspace wrote; empty otherwise. */
    path: string;
    local: LocalFile | undefined;
    /** The name of the field of a form; absent for the whole body. */
    field?: string | undefined;
    /** The path handed to the run for it. */
    given?: string | undefined;
};

export type FileBytes = { filename: string; bytes: SendBody };

/** A refusal, followed by what the caller tells the reader to do; the window says that itself. */
function withAdvice(refusal: string, { advice }: FileSupply): string {
    return advice === undefined ? refusal : `${refusal}. ${advice}`;
}

/** What a refusal calls the place the file goes. */
function slotOf({ field }: SentFile): string {
    return field === undefined ? 'the body' : `the field "${field}"`;
}

/** A file of this machine, wherever it is; `unreadable` is what the send says when it cannot be read. */
async function machineBytes(
    place: BodyFilesPlace,
    path: string,
    slot: string,
    unreadable: string,
): Promise<FileBytes> {
    return {
        filename: basename(path),
        bytes: await readMachineFile(place.root, path, slot, unreadable),
    };
}

function chosenBytes(place: BodyFilesPlace, file: SentFile, path: string): Promise<FileBytes> {
    const slot = slotOf(file);
    const gone = `the file chosen for ${slot} is no longer where it was: ${win32.basename(path)}`;

    return machineBytes(place, path, slot, withAdvice(gone, place));
}

/**
 * The bytes of the file of a field: the one handed to the run, else the one the person chose on
 * this machine, else the path an older workspace wrote. With none, the send says which field.
 */
export async function bodyFileBytes(place: BodyFilesPlace, file: SentFile): Promise<FileBytes> {
    const slot = slotOf(file);

    if (file.given !== undefined) {
        const name = win32.basename(file.given);
        const unreadable = `the file handed to ${slot} cannot be read: ${name}`;

        return machineBytes(place, file.given, slot, unreadable);
    }

    const chosen =
        file.local === undefined ? null : await localFileSource(place.root, place, file.local.id);

    if (chosen !== null) {
        return chosenBytes(place, file, chosen);
    }

    if (file.path === '') {
        throw new RepoFileError(withAdvice(`no file is chosen for ${slot}`, place));
    }

    const bytes = await readRepoFile(place.root, file.path, slot);

    return { filename: basename(file.path), bytes };
}
