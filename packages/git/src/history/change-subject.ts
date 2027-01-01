import type { ChangeUnit, Mark } from './change-units.js';
import { CONTAINER_KINDS, folderOf, NAMED_BY_FILE, type SubjectKind } from './subject-kind.js';

export type ChangeVerb = 'create' | 'edit' | 'delete' | 'move' | 'mixed';

/** A kind a change wrote and how many things of it. */
export type Tally = { what: SubjectKind; count: number };

/** What a change is about, before any name is read. */
export type ChangeSubject = {
    verb: ChangeVerb;
    /** The kind that holds the others among those it wrote; null when it wrote nothing. */
    what: SubjectKind | null;
    /** The one that names it; null when it counts several, or none. */
    unit: ChangeUnit | null;
    /** How many of `what`. */
    count: number;
    /** The next kind it wrote too; null for one kind alone. */
    also: Tally | null;
    /** How many things `what` and `also` leave out. */
    more: number;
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
    // Above a request: renaming a model or a response rewrites those that call it.
    model: 5,
    response: 6,
    request: 7,
    connection: 8,
    environment: 9,
    doc: 10,
    globals: 11,
    schema: 12,
    definition: 13,
    file: 14,
    order: 15,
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

/** A model or response renamed rewrites those that call it: the rename is what happened. */
function renamedAlone(units: readonly ChangeUnit[]): ChangeUnit | undefined {
    const renamed = units.find(
        (unit) =>
            NAMED_BY_FILE.has(unit.kind) && unit.mark === 'modified' && unit.from !== undefined,
    );

    return units.every((unit) => unit.mark === 'modified') ? renamed : undefined;
}

/**
 * What a title counts. A container that came or left alone speaks for all it held; past one thing,
 * everything written is counted, what a new folder holds included.
 */
function toldBy(units: readonly ChangeUnit[]): readonly ChangeUnit[] {
    const renamed = renamedAlone(units);
    const outer = outermost(units);

    if (renamed !== undefined) {
        return [renamed];
    }

    return outer.length > 1 ? units : outer;
}

/** How many of each kind, in the order the units come in. */
function talliesOf(units: readonly ChangeUnit[]): Tally[] {
    const kinds = Map.groupBy(units, (unit) => unit.kind);

    return [...kinds].map(([what, all]) => ({ what, count: all.length }));
}

export function changeSubject(units: readonly ChangeUnit[]): ChangeSubject {
    const told = toldBy(units).toSorted((one, other) => WEIGHT[one.kind] - WEIGHT[other.kind]);
    const [first] = told;

    if (first === undefined) {
        return { verb: 'mixed', what: null, unit: null, count: 0, also: null, more: 0 };
    }

    const [, also = null, ...rest] = talliesOf(told);
    const verb = told.every((unit) => unit.mark === first.mark) ? VERBS[first.mark] : 'mixed';
    const unit = told.length === 1 ? first : null;
    const count = told.filter((each) => each.kind === first.kind).length;
    const more = rest.reduce((sum, tally) => sum + tally.count, 0);

    return { verb, what: first.kind, unit, count, also, more };
}
