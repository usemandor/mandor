import { changeUnits } from '../history/change-units.js';
import type { ChangedFile } from '../history/history-entry.js';
import { readHistoryEntry } from '../history/read-history-entry.js';
import type { UndoKind } from '../history/undo-trailer.js';
import { containersOf, holderOf } from './places-of-path.js';
import { selectedFiles } from './selected-files.js';

/** What can be known of taking a change back before anything is looked at on disk. */
export type UndoScope = {
    kind: UndoKind;
    /** Every file it may write or delete. */
    places: string[];
};

/** Restoring is taking back a deletion; anything else is reverting. A move deletes nothing. */
export function undoKindOf(files: readonly ChangedFile[]): UndoKind {
    return changeUnits(files).some((unit) => unit.mark === 'deleted') ? 'restore' : 'revert';
}

function placesOfFile(path: string): string[] {
    const paths = [path, ...containersOf(path)];

    return [...paths, ...paths.flatMap((each) => holderOf(each)?.file ?? [])];
}

/**
 * The scope of an undo, for whoever saves it: what waits to be saved at those places goes
 * first, and they are what the new change holds. Null for a change the repo does not have.
 */
export async function undoScope(
    root: string,
    id: string,
    paths?: readonly string[],
): Promise<UndoScope | null> {
    const entry = await readHistoryEntry(root, id);

    if (entry === null) {
        return null;
    }

    const places = new Set(entry.files.flatMap((file) => placesOfFile(file.path)));

    return { kind: undoKindOf(selectedFiles(entry.files, paths)), places: [...places] };
}
