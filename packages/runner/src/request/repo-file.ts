import { realpath } from 'node:fs/promises';
import { isAbsolute, relative, resolve, sep, win32 } from 'node:path';

import type { SendBody } from '@mandor/transport-sync';

import { fileBody } from './file-body.js';
import { RepoFileError } from './repo-file-error.js';

/**
 * The folders of the repo that belong to the app and not to the work: history, whose settings
 * may hold a token in the address it syncs with, and what never leaves the machine. Compared
 * without case, since a disk that ignores it reads `.GIT` as `.git`.
 */
const APP_FOLDERS = ['.git', '.mandor'];

/** Whether `target` lives under `root`, once both are written the same way. */
function inside(root: string, target: string): boolean {
    const path = relative(root, target);

    return path !== '' && !path.startsWith('..') && !isAbsolute(path);
}

/** Whether the first folder `target` sits in under `root` is one of the app. */
function inAppFolder(root: string, target: string): boolean {
    const [first] = relative(root, target).split(sep);

    return first !== undefined && APP_FOLDERS.includes(first.toLowerCase());
}

/** Whether `target` lives under `root` and outside the folders of the app. */
function servable(root: string, target: string): boolean {
    return inside(root, target) && !inAppFolder(root, target);
}

/**
 * A refusal that says which file, by its name alone: the person has several, and a path says
 * where they live. Windows rules split at either separator, whichever system wrote the path.
 */
function refused(slot: string, why: string, path: string): RepoFileError {
    return new RepoFileError(`the file of ${slot} ${why}: ${win32.basename(path)}`);
}

const OUTSIDE = 'is outside what a request may send';

/**
 * Reads a file of the repo a request names. The schema already refuses a path that climbs out,
 * but the renderer is what a stranger reaches, so main checks again against the real path: a
 * link inside the repo that leads outside of it is refused too. A collection someone shares can
 * name any file as a body and send it where they choose, so the folders of the app are refused
 * the same way, by name or through a link.
 */
export async function readRepoFile(
    root: string,
    path: string,
    slot = 'the body',
): Promise<SendBody> {
    const candidate = resolve(root, path);

    if (isAbsolute(path) || !servable(resolve(root), candidate)) {
        throw refused(slot, OUTSIDE, path);
    }

    try {
        const real = await realpath(candidate);

        if (!servable(await realpath(root), real)) {
            throw refused(slot, OUTSIDE, path);
        }

        return await fileBody(real, path);
    } catch (error) {
        if (error instanceof RepoFileError) {
            throw error;
        }

        throw refused(slot, 'cannot be read', path);
    }
}

/**
 * Reads a file of this machine that the person chose for a request, or handed to a run. It may
 * be anywhere but in the folders of the app. `unreadable` is what is said when it cannot be read.
 */
export async function readMachineFile(
    root: string,
    path: string,
    slot: string,
    unreadable: string,
): Promise<SendBody> {
    try {
        const real = await realpath(path);
        const base = await realpath(root);

        if (inside(base, real) && inAppFolder(base, real)) {
            throw refused(slot, OUTSIDE, path);
        }

        return await fileBody(real, win32.basename(path));
    } catch (error) {
        if (error instanceof RepoFileError) {
            throw error;
        }

        throw new RepoFileError(unreadable);
    }
}
