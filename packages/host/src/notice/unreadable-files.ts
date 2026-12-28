import { dirname } from 'node:path';

import type { LoadWarning } from '@mandor/store-fs';

import type { Logger } from '../log/create-logger.js';
import { activeOrigin } from '../origin/active-origin.js';
import { type FileNoticeCodes, raiseFiles, toldFiles } from './file-notice.js';
import type { NoticeOutbox } from './raise-notice.js';

/** What a handler that reads files needs to say that one could not be read. */
export type UnreadableDeps = {
    notices: NoticeOutbox;
    logger: Logger;
};

const CODES: FileNoticeCodes = {
    named: 'files-unreadable',
    unnamed: 'files-unreadable-unnamed',
};

/** Whether a read looked at a file: one it looked at and did not fail on reads again. */
export type Looked = (path: string) => boolean;

/** What a read of every file of one folder looked at. */
export function directlyIn(folder: string): Looked {
    return (path) => dirname(path) === folder;
}

/** Of what a read just looked at, only what failed again stays counted. */
function forgetReadAgain(
    known: Map<string, string>,
    looked: Looked,
    warnings: readonly LoadWarning[],
): void {
    const failing = new Set(warnings.map((warning) => warning.path));

    for (const path of known.keys()) {
        if (looked(path) && !failing.has(path)) {
            known.delete(path);
        }
    }
}

/**
 * Says that some files of the repo could not be read. The log gets the path and the reason of
 * each one, which is what someone looking into it needs; the window gets a code with the count
 * and the names the files carry, which is what the person needs, and never a path or an id. When
 * none of them carries a name the code says so (`files-unreadable-unnamed`) and lists nothing.
 *
 * The lateral reloads the collection often, so a file already told is not told again: only a file
 * not told yet raises a notice, and that notice counts every file told so far, under one key
 * per origin so the window folds it into a single toast. A caller says in `looked` which files
 * it read, so one put right leaves the count and is told if it breaks again.
 */
export function reportUnreadable(
    outbox: NoticeOutbox,
    logger: Logger,
    warnings: readonly LoadWarning[],
    looked?: Looked,
): void {
    const key = `files-unreadable:${activeOrigin()?.id ?? ''}`;
    const known = toldFiles(outbox, key);

    if (looked !== undefined) {
        forgetReadAgain(known, looked, warnings);
    }

    const fresh = warnings.filter((warning) => !known.has(warning.path));

    for (const warning of fresh) {
        logger.log('warn', `${warning.path} could not be read: ${warning.message}`);
        known.set(warning.path, warning.name ?? '');
    }

    if (fresh.length > 0) {
        raiseFiles(outbox, CODES, key, known);
    }
}
