import { changeSubject, type ChangeSubject, type ChangeVerb } from './change-subject.js';
import { changeUnits } from './change-units.js';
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
    count: number;
};

/** The texts whose names the title of a change needs, so they can be read all at once. */
export function namedFiles(entry: HistoryEntry): { path: string; blob: string }[] {
    const { unit } = changeSubject(changeUnits(entry.files));

    return unit === null ? [] : sidesOf(unit.file);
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

/** The name the one thing of a change had and the one it has; empty for several things. */
function namesOf(
    file: ChangedFile | undefined,
    names: ReadonlyMap<string, string>,
): { before: string; name: string } {
    const before = names.get(file?.before ?? '') ?? '';

    return { before, name: names.get(file?.after ?? '') ?? before };
}

export function changeTitle(entry: HistoryEntry, names: ReadonlyMap<string, string>): ChangeTitle {
    const subject = changeSubject(changeUnits(entry.files));
    const { verb, what, unit, count } = subject;
    const undoes = undoneBy(entry.message)?.kind ?? null;
    const { before, name } = namesOf(unit?.file, names);
    const title = { undoes, verb, what, name, from: '', count };

    if (emptied(entry, subject)) {
        return { ...title, verb: 'empty', what: null, name: '' };
    }

    if (verb === 'edit' && before !== '' && name !== before) {
        return { ...title, verb: 'rename', from: before };
    }

    return title;
}
