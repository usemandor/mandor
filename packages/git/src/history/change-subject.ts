import type { ChangeUnit, Mark } from './change-units.js';
import { CONTAINER_KINDS, folderOf, type SubjectKind } from './subject-kind.js';

export type ChangeVerb = 'create' | 'edit' | 'delete' | 'move' | 'mixed';

/** What a change is about, before any name is read. */
export type ChangeSubject = {
    verb: ChangeVerb;
    /** The thing it is about; null when it did different things to several. */
    what: SubjectKind | null;
    /** The one that names it; null when several of a kind do, or none. */
    unit: ChangeUnit | null;
    count: number;
};

const VERBS: Record<Mark, ChangeVerb> = {
    added: 'create',
    modified: 'edit',
    deleted: 'delete',
    moved: 'move',
};

/** Which of the kinds a change mixes names it: the one that holds the others comes first. */
const WEIGHT: Record<SubjectKind, number> = {
    workspace: 0,
    collection: 1,
    folder: 2,
    docFolder: 3,
    modelFolder: 4,
    // Above a request: renaming a model rewrites those that call it.
    model: 5,
    request: 6,
    connection: 7,
    environment: 8,
    doc: 9,
    globals: 10,
    schema: 11,
    file: 12,
    order: 13,
};

/** A workspace, collection or folder that arrived or left speaks for all it held. */
function outermost(units: readonly ChangeUnit[]): ChangeUnit[] {
    const whole = units.filter(
        (unit) => CONTAINER_KINDS.has(unit.kind) && unit.mark !== 'modified',
    );
    const holds = (container: ChangeUnit, unit: ChangeUnit): boolean =>
        unit !== container &&
        unit.mark === container.mark &&
        unit.file.path.startsWith(`${folderOf(container.file.path)}/`);

    return units.filter((unit) => !whole.some((container) => holds(container, unit)));
}

export function changeSubject(units: readonly ChangeUnit[]): ChangeSubject {
    const [first, ...others] = outermost(units).toSorted(
        (one, other) => WEIGHT[one.kind] - WEIGHT[other.kind],
    );

    if (first === undefined) {
        return { verb: 'mixed', what: null, unit: null, count: 0 };
    }

    if (others.some((unit) => unit.mark !== first.mark)) {
        return { verb: 'mixed', what: null, unit: null, count: others.length + 1 };
    }

    const count = 1 + others.filter((unit) => unit.kind === first.kind).length;
    const unit = count === 1 ? first : null;

    return { verb: VERBS[first.mark], what: first.kind, unit, count };
}
