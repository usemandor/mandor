import { mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import { mergeFile, resolveFile, type Decision } from '@mandor/merge';
import { IdError, type ConflictRecord } from '@mandor/schema';
import {
    atomicWrite,
    folderHoldsWork,
    inTurn,
    listConflicts,
    readTextOrNull,
    removeConflict,
    removeRepoFile,
} from '@mandor/store-fs';

import { announceImport, requestSync } from '../origin/origin-runtime.js';
import { announceConflictsChanged } from '../repo/conflict-events.js';
import { entitiesOfPaths } from '../repo/entities-of-paths.js';
import { reshapeRepo } from '../repo/reshape-repo.js';
import { trackWrite } from '../runtime/write-drain.js';
import { clashOfRecord } from './clash-of-record.js';
import { ConflictOpenError } from './conflict-open-error.js';
import { isFolderFile, removeBareFolders, restoreFolderFiles } from './folder-files.js';
import { standingChoices } from './question-stamp.js';

/** The record the repo keeps under this id. An id with no record is a request that is wrong. */
async function recordOf(root: string, id: string): Promise<ConflictRecord> {
    const { conflicts } = await listConflicts(root);
    const kept = conflicts.find((each) => each.id === id);

    if (kept === undefined) {
        throw new IdError(id);
    }

    return kept.record;
}

/** The clash is closed: its record goes, the window asks for the list again, and the sync goes on. */
async function closed(root: string, id: string): Promise<void> {
    await removeConflict(root, id);
    announceConflictsChanged(root);
    requestSync();
}

/**
 * The file with the answers in it, or gone when the answers leave nothing of it. The folders
 * above it follow: they come back with the file and go when nothing is left in them.
 */
async function writeAnswered(
    root: string,
    { path, folders = {} }: ConflictRecord,
    text: string | null,
): Promise<void> {
    const file = join(root, path);

    if (text !== null) {
        await mkdir(dirname(file), { recursive: true });
        await atomicWrite(file, text);
        await restoreFolderFiles(root, Object.entries(folders));

        return;
    }

    // A folder that still holds something keeps the file that names it, whatever was answered.
    if (!isFolderFile(path) || !(await folderHoldsWork(root, path))) {
        await removeRepoFile(root, path);
    }

    await removeBareFolders(root, Object.keys(folders));
}

/**
 * Closes a clash with the answers of a person. The merge runs again over the file as it is now
 * and the three texts the record kept, so an answer finds its question by id, and counts only
 * while that question asks what it asked when it was answered. If any question is left open the
 * clash stays as it was, nothing is written and the window reads the questions again. What lands
 * is committed in the act, the window is told to read the entity again, and the sync that was
 * waiting goes on.
 */
export async function resolveConflict(
    root: string,
    id: string,
    choices: Readonly<Record<string, Decision>>,
    seen: Readonly<Record<string, string>>,
): Promise<void> {
    const record = await recordOf(root, id);
    const clash = await clashOfRecord(root, record);

    // Every question was answered since, by hand or by the other side: only the record is left.
    if (clash === null) {
        return closed(root, id);
    }

    const change = { kind: 'resolve-conflict', name: clash.name } as const;
    const paths = [record.path, ...Object.keys(record.folders ?? {})];

    await reshapeRepo({ root, paths, change }, async () => {
        const ours = await readTextOrNull(join(root, record.path));
        const sides = { path: record.path, base: record.base, ours, theirs: record.theirs };
        const standing = standingChoices(mergeFile(sides).conflicts, choices, seen);
        const merged = resolveFile(sides, standing);

        if (merged.conflicts.length > 0) {
            announceConflictsChanged(root);
            throw new ConflictOpenError(id, merged.conflicts.length);
        }

        await writeAnswered(root, record, merged.text);
        await removeConflict(root, id);
    });
    // The window holds the text from before the answers: a tab open on it reads them now, and the
    // tree draws the folders that came back or went with them.
    announceImport(root, entitiesOfPaths(paths));
    announceConflictsChanged(root);
    requestSync();
}

/** Closes a clash leaving this copy as it is: the file keeps what it has and the sync goes on. */
export async function keepMine(root: string, id: string): Promise<void> {
    await recordOf(root, id);
    await trackWrite(inTurn(root, () => removeConflict(root, id)));
    announceConflictsChanged(root);
    requestSync();
}
