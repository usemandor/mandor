import { isObject, ownValue } from '../value/plain-object.js';
import { sameValue } from '../value/same-value.js';

export type Row = Record<string, unknown>;

/** The three lists of a list of rows, and the field that tells one row from another. */
export type IdentifiedRows = { field: string; base: Row[]; ours: Row[]; theirs: Row[] };

/** In this order: an `id` says more than a `name`, and a `name` more than a `key`. */
const IDENTITY_FIELDS = ['id', 'name', 'key'] as const;

function rowsOnly(list: readonly unknown[]): Row[] | undefined {
    const rows = list.filter(isObject);

    return rows.length === list.length ? rows : undefined;
}

/** A call to a shared response has no name: the one it calls tells it apart. */
const STAND_INS: Partial<Record<string, string>> = { name: '$ref' };

/** What a row is told by. */
function identityIn(row: Row, field: string): unknown {
    return ownValue(row, field) ?? ownValue(row, STAND_INS[field] ?? field);
}

function hasStringField(rows: readonly Row[], field: string): boolean {
    return rows.every((row) => typeof identityIn(row, field) === 'string');
}

/**
 * The field that names every row of the three lists, or nothing. It has to be there as a string
 * in all of them: a field half the rows lack cannot tell a row from a new one.
 */
export function identifyRows(
    base: readonly unknown[],
    ours: readonly unknown[],
    theirs: readonly unknown[],
): IdentifiedRows | undefined {
    const baseRows = rowsOnly(base);
    const oursRows = rowsOnly(ours);
    const theirsRows = rowsOnly(theirs);

    if (baseRows === undefined || oursRows === undefined || theirsRows === undefined) {
        return undefined;
    }

    const lists = [baseRows, oursRows, theirsRows];
    const field = IDENTITY_FIELDS.find((each) => lists.every((rows) => hasStringField(rows, each)));

    if (field === undefined) {
        return undefined;
    }

    return { field, base: baseRows, ours: oursRows, theirs: theirsRows };
}

/**
 * The rows by key: their identity and how many rows before them in the list had the same one.
 * A repeated key is legal (two `Accept` headers), so the identity alone would merge them.
 */
export function keyedRows(rows: readonly Row[], field: string): Map<string, Row> {
    const seen = new Map<string, number>();
    const keyed = new Map<string, Row>();

    for (const row of rows) {
        const identity = String(identityIn(row, field));
        const occurrence = seen.get(identity) ?? 0;

        seen.set(identity, occurrence + 1);
        keyed.set(`${identity}#${String(occurrence)}`, row);
    }

    return keyed;
}

/** The rows of a list still free under their keys, together with those of the same identity. */
type Free = Map<string, Map<string, Row>>;

/** By identity, so a row is looked for among its namesakes and not along the whole list. */
function freeRows(known: ReadonlyMap<string, Row>, field: string): Free {
    const groups = Map.groupBy(known, ([, row]) => String(identityIn(row, field)));

    return new Map([...groups].map(([identity, rows]) => [identity, new Map(rows)]));
}

/** Takes the first row still free that shares the identity and fits, and says its key. */
function claim(free: Free, identity: string, fits: (other: Row) => boolean): string | undefined {
    const namesakes = free.get(identity) ?? new Map<string, Row>();

    for (const [key, other] of namesakes) {
        if (fits(other)) {
            namesakes.delete(key);

            return key;
        }
    }

    return undefined;
}

function unusedKey(identity: string, used: ReadonlySet<string>): string {
    let occurrence = 0;

    while (used.has(`${identity}#${String(occurrence)}`)) {
        occurrence += 1;
    }

    return `${identity}#${String(occurrence)}`;
}

/**
 * The rows under the keys of the rows they come from: one equal to a known row is that row, the
 * rest follow the order of their identity, and what is left over is new. Counting rows alone
 * would read the removal of the first of two `Accept` headers as the removal of the second.
 */
export function alignedRows(
    rows: readonly Row[],
    field: string,
    known: ReadonlyMap<string, Row>,
): Map<string, Row> {
    const free = freeRows(known, field);
    const used = new Set(known.keys());
    const identified = rows.map((row) => ({ row, identity: String(identityIn(row, field)) }));
    const equal = identified.map(({ row, identity }) =>
        claim(free, identity, (other) => sameValue(other, row)),
    );
    const aligned = new Map<string, Row>();

    for (const [at, { row, identity }] of identified.entries()) {
        const key = equal[at] ?? claim(free, identity, () => true) ?? unusedKey(identity, used);

        used.add(key);
        aligned.set(key, row);
    }

    return aligned;
}
