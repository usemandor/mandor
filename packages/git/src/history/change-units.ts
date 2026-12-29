import type { ChangedFile } from './history-entry.js';
import {
    CONTAINER_KINDS,
    fileNameOf,
    folderOf,
    NAMED_BY_FILE,
    subjectKindOf,
    type SubjectKind,
} from './subject-kind.js';

export type Mark = 'added' | 'modified' | 'deleted' | 'moved';

/** One thing a change did, as a person counts it: a move is one, though git sees two files. */
export type ChangeUnit = {
    kind: SubjectKind;
    mark: Mark;
    /** The file as it is after the change; the one that left, for a deletion. */
    file: ChangedFile;
    /** Where it came from, for a move or a model or response renamed. */
    from?: ChangedFile | undefined;
};

/** The levels whose order file changes only because something arrived or left beside it. */
const LEVELS: ReadonlySet<SubjectKind> = new Set([
    'collection',
    'folder',
    'docFolder',
    'modelFolder',
]);

/** Whether a file is bookkeeping of another one in the same change. */
function isBookkeeping(file: ChangedFile, files: readonly ChangedFile[]): boolean {
    const kind = subjectKindOf(file.path);

    if (kind === 'order') {
        return true;
    }

    if (file.path.endsWith('.graphql')) {
        const yaml = file.path.replace(/\.graphql$/u, '.yaml');

        return files.some((other) => other.path === yaml);
    }

    const holds = (other: ChangedFile): boolean =>
        other.status !== 'modified' && other.path.startsWith(`${folderOf(file.path)}/`);

    return LEVELS.has(kind) && file.status === 'modified' && files.some(holds);
}

/** What a file is told by wherever it sits: its own name, or its folder's for a level file. */
function identityOf(path: string): string {
    const kind = subjectKindOf(path);
    const name = CONTAINER_KINDS.has(kind) ? fileNameOf(folderOf(path)) : fileNameOf(path);

    return `${kind}:${name}`;
}

/** The one that left which this arrival is, if it is one. */
function originOf(
    file: ChangedFile,
    left: ReadonlyMap<string, ChangedFile>,
): ChangedFile | undefined {
    if (file.status !== 'added') {
        return undefined;
    }

    return left.get(identityOf(file.path));
}

/** Pairs a file that left with the one of the same identity that arrived: a move. */
function paired(files: readonly ChangedFile[]): ChangeUnit[] {
    const left = new Map(
        files
            .filter((file) => file.status === 'deleted')
            .map((file) => [identityOf(file.path), file]),
    );
    const units: ChangeUnit[] = [];

    for (const file of files) {
        const from = originOf(file, left);
        const kind = subjectKindOf(file.path);

        if (from !== undefined) {
            left.delete(identityOf(file.path));
        }

        units.push({ kind, mark: from === undefined ? file.status : 'moved', file, from });
    }

    const moved = new Set(units.map((unit) => unit.from));

    return units.filter((unit) => !moved.has(unit.file));
}

function namedByFileMarked(units: readonly ChangeUnit[], mark: Mark): ChangeUnit[] {
    return units.filter((unit) => NAMED_BY_FILE.has(unit.kind) && unit.mark === mark);
}

/** The model that left which one that came was: by the file it names, or else by its text. */
function formerModels(units: readonly ChangeUnit[]): Map<ChangeUnit, ChangeUnit | undefined> {
    const left = namedByFileMarked(units, 'deleted');
    const byPath = new Map(left.map((unit) => [unit.file.path, unit]));
    const added = namedByFileMarked(units, 'added');
    const named = new Set(added.map((unit) => unit.file.renamedFrom));
    const byText = Map.groupBy(
        left.filter((unit) => !named.has(unit.file.path)),
        (unit) => unit.file.before,
    );

    // Each arrival takes one of those that left with its text, so none is taken twice.
    return new Map(
        added.map((unit) => [
            unit,
            byPath.get(unit.file.renamedFrom ?? '') ?? byText.get(unit.file.after)?.shift(),
        ]),
    );
}

/**
 * The file of a model is its name, so renaming one takes a file away and brings another: with
 * the same text, to the letter, in both, or one that only says its own new name, they are one
 * model that changed. One for one.
 */
function renamedModels(units: readonly ChangeUnit[]): ChangeUnit[] {
    const former = formerModels(units);
    const taken = new Set(former.values());

    return units
        .filter((unit) => !taken.has(unit))
        .map((unit): ChangeUnit => {
            const was = former.get(unit);

            return was === undefined ? unit : { ...unit, mark: 'modified', from: was.file };
        });
}

/**
 * The things one change did. Order files and the other bookkeeping are left out unless there is
 * nothing else, as after a reorder.
 */
export function changeUnits(files: readonly ChangedFile[]): ChangeUnit[] {
    const told = files.filter((file) => !isBookkeeping(file, files));

    return renamedModels(paired(told.length === 0 ? files : told));
}
