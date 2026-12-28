import { basename } from 'node:path/posix';

import { MODEL_SUFFIX } from '@mandor/schema';
import { selfRenaming } from '@mandor/store-fs';

import { blobIdOf } from '../repo/blob-id.js';
import { blobText } from '../repo/blob-text.js';
import type { ChangedFile, HistoryEntry } from './history-entry.js';
import { subjectKindOf } from './subject-kind.js';

/** A model file that left or came, with the text it had or has. */
type Sided = { file: ChangedFile; blob: string };

/** What tells each side of a change: the models that are only on it, and where the others are. */
const SIDES = {
    before: { mine: 'deleted', theirs: 'added', other: 'after' },
    after: { mine: 'added', theirs: 'deleted', other: 'before' },
} as const;

/** The models of a change on one side whose text is on no file of the other. */
function unpaired(files: readonly ChangedFile[], side: keyof typeof SIDES): Sided[] {
    const { mine, theirs, other } = SIDES[side];
    const models = files.filter((file) => subjectKindOf(file.path) === 'model');
    const there = new Set(
        models.filter((file) => file.status === theirs).map((file) => file[other]),
    );

    return models.flatMap((file) => {
        const blob = file[side];
        const alone = file.status === mine && blob !== null && !there.has(blob);

        return alone ? [{ file, blob }] : [];
    });
}

/** The name of the model a path is the file of. */
function nameOf(path: string): string {
    return basename(path, MODEL_SUFFIX);
}

/** The workspace a model is of: `workspaces/<id>`, the first two of its path. */
function workspaceOf(path: string): string {
    return path.split('/').slice(0, 2).join('/');
}

/**
 * The file that came holding what one that left says once renamed to its name. Only the one that
 * left is read: what came is told apart by the id git already gives it.
 */
async function renamedOne(
    root: string,
    gone: Sided,
    came: readonly Sided[],
): Promise<ChangedFile | undefined> {
    const near = came.filter(
        ({ file }) =>
            file.renamedFrom === undefined &&
            workspaceOf(file.path) === workspaceOf(gone.file.path),
    );

    if (near.length === 0) {
        return undefined;
    }

    const { path } = gone.file;
    const renaming = selfRenaming({ path, text: await blobText(root, gone.blob) }, nameOf(path));

    if (renaming === undefined) {
        return undefined;
    }

    return near.find(({ file, blob }) => blobIdOf(renaming(nameOf(file.path)), blob) === blob)
        ?.file;
}

/** Marks the file each renamed model that calls itself came to; the others are left as read. */
async function markedEntry(root: string, entry: HistoryEntry): Promise<void> {
    const came = unpaired(entry.files, 'after');

    if (came.length === 0) {
        return;
    }

    for (const gone of unpaired(entry.files, 'before')) {
        const renamed = await renamedOne(root, gone, came);

        if (renamed !== undefined) {
            renamed.renamedFrom = gone.file.path;
        }
    }
}

/**
 * The changes with the renames git cannot tell by itself: a model that calls itself says its new
 * name inside, so the file that came is not, to the letter, the one that left.
 */
export async function markSelfCalledRenames(
    root: string,
    entries: HistoryEntry[],
): Promise<HistoryEntry[]> {
    for (const entry of entries) {
        await markedEntry(root, entry);
    }

    return entries;
}
