import {
    changeSubject,
    type ChangeSubject,
    type ChangeVerb,
    type Tally,
} from './change-subject.js';
import { changeUnits, type ChangeUnit } from './change-units.js';
import { nameKey } from './blob-names.js';
import type { ChangedFile, HistoryEntry } from './history-entry.js';
import type { SubjectKind } from './subject-kind.js';
import { undoneBy, type UndoKind } from './undo-trailer.js';

export type TitleVerb = ChangeVerb | 'rename' | 'empty';

/**
 * What a change is called, made from what changed and never from the message saved with it, so
 * a change made outside the app reads the same. Whoever shows it puts it in words.
 */
export type ChangeTitle = {
    /** Set for a change that took another one back. */
    undoes: UndoKind | null;
    verb: TitleVerb;
    what: SubjectKind | null;
    /** The name of the one thing it is about; empty when it is about several. */
    name: string;
    /** The name it had, for a rename. */
    from: string;
    /** How many of `what`. */
    count: number;
    /** The next kind it wrote too; null for one kind alone. */
    also: Tally | null;
    /** How many things `what` and `also` leave out. */
    more: number;
};

/** The texts whose names the title of a change needs, so they can be read all at once. */
export function namedFiles(entry: HistoryEntry): { path: string; blob: string }[] {
    const { unit } = changeSubject(changeUnits(entry.files));

    if (unit === null) {
        return [];
    }

    return [unit.file, unit.from ?? []].flat().flatMap(sidesOf);
}

/** Both texts of a file, the one after first. */
export function sidesOf(file: ChangedFile): { path: string; blob: string }[] {
    const blobs = [file.after, file.before].filter((blob) => blob !== null);

    return blobs.map((blob) => ({ path: file.path, blob }));
}

/** Emptying leaves the origin with no workspace: the one delete that has a name of its own. */
function emptied(entry: HistoryEntry, subject: ChangeSubject): boolean {
    const message = entry.message.split('\n', 1)[0];

    return subject.verb === 'delete' && subject.what === 'workspace' && message === 'empty repo';
}

/** The name a file had or has in one of its two texts, when it was read. */
function nameAt(names: ReadonlyMap<string, string>, path: string, blob: string | null) {
    return blob === null ? undefined : names.get(nameKey(path, blob));
}

/** The name the one thing of a change had and the one it has; empty for several things. */
function namesOf(
    unit: ChangeUnit | null,
    names: ReadonlyMap<string, string>,
): { before: string; name: string } {
    if (unit === null) {
        return { before: '', name: '' };
    }

    const { file, from = file } = unit;
    const before = nameAt(names, from.path, from.before) ?? '';

    return { before, name: nameAt(names, file.path, file.after) ?? before };
}

export function changeTitle(entry: HistoryEntry, names: ReadonlyMap<string, string>): ChangeTitle {
    const subject = changeSubject(changeUnits(entry.files));
    const { verb, what, unit, count, also, more } = subject;
    const undoes = undoneBy(entry.message)?.kind ?? null;
    const { before, name } = namesOf(unit, names);
    const title = { undoes, verb, what, name, from: '', count, also, more };

    if (emptied(entry, subject)) {
        return { ...title, verb: 'empty', what: null, name: '', also: null, more: 0 };
    }

    if (verb === 'edit' && before !== '' && name !== before) {
        return { ...title, verb: 'rename', from: before };
    }

    return title;
}
