import { blobMethods } from './blob-methods.js';
import { blobNames, nameKey, type NamedFile } from './blob-names.js';
import { changeUnits, type ChangeUnit, type Mark } from './change-units.js';
import { sidesOf } from './change-title.js';
import type { ChangedFile, HistoryEntry } from './history-entry.js';
import { lineCounts, type LineCount } from './line-counts.js';
import { rowsFor, type ChangeSummary } from './list-changes.js';
import { placesOf, type FilePlace } from './file-places.js';
import { readHistoryEntry } from './read-history-entry.js';
import type { SubjectKind } from './subject-kind.js';
import { unitsInOrder } from './units-in-order.js';
import { unsyncedChanges } from './unsynced-changes.js';

/** One thing a change did, with what a person needs to tell it apart. */
export type ChangeFile = FilePlace &
    LineCount & {
        file: ChangedFile;
        /** Where it came from, for a move. */
        from?: ChangedFile | undefined;
        kind: SubjectKind;
        mark: Mark;
        /** Empty for a file with no name of its own, as the globals. */
        name: string;
        /** Of a request. */
        method?: string | undefined;
    };

export type ChangeDetail = ChangeSummary & {
    files: ChangeFile[];
    added: number;
    removed: number;
};

/** What `read` says of the text a thing reads by: the one after, or the one it had when it left. */
function shownIn(read: ReadonlyMap<string, string>, unit: ChangeUnit): string | undefined {
    const [now] = sidesOf(unit.file).map((side) => read.get(nameKey(side.path, side.blob)));

    return now;
}

/** The files of a change as a person counts them, in the order of their paths. */
async function filesOf(root: string, entry: HistoryEntry): Promise<ChangeFile[]> {
    const units = unitsInOrder(changeUnits(entry.files));
    const named: NamedFile[] = units.flatMap((unit) => sidesOf(unit.file));
    const requests = units
        .filter((unit) => unit.kind === 'request')
        .flatMap((unit) => sidesOf(unit.file).slice(0, 1));
    const [names, countOf, placeOf, methods] = await Promise.all([
        blobNames(root, named),
        lineCounts(root, entry.id),
        placesOf(root, entry, units),
        blobMethods(
            root,
            requests.map((side) => side.blob),
        ),
    ]);

    return units.map((unit) => ({
        ...placeOf(unit),
        ...countOf(unit.file.path),
        file: unit.file,
        from: unit.from,
        kind: unit.kind,
        mark: unit.mark,
        name: shownIn(names, unit) ?? '',
        method: shownIn(methods, unit),
    }));
}

function total(files: readonly ChangeFile[], key: keyof LineCount): number {
    return files.reduce((sum, file) => sum + file[key], 0);
}

/** One change with its files, or null when the repo has no such change of its work. */
export async function readChange(root: string, id: string): Promise<ChangeDetail | null> {
    const entry = await readHistoryEntry(root, id);

    if (entry === null) {
        return null;
    }

    const [rowOf, files] = await Promise.all([
        unsyncedChanges(root).then((unsynced) => rowsFor(root, [entry], unsynced)),
        filesOf(root, entry),
    ]);

    return {
        ...rowOf(entry),
        files,
        added: total(files, 'added'),
        removed: total(files, 'removed'),
    };
}
