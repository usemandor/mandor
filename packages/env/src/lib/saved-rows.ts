import type { Variable } from '@mandor/schema';

/**
 * What the file holds of one row on screen. A variable has no identity of its own and every edit
 * makes a new object, so the objects of a row carry the same box from edit to edit.
 */
type Row = { saved: Variable | null };

const ROWS = new WeakMap<Variable, Row>();

/** A row no edit has touched is as the file holds it. */
function rowOf(variable: Variable): Row {
    const row = ROWS.get(variable) ?? { saved: variable };

    ROWS.set(variable, row);

    return row;
}

/** Hands the row of `before` on to what an edit made of it; without one the line is new. */
export function followRow(before: Variable | undefined, after: Variable): void {
    ROWS.set(after, before === undefined ? { saved: null } : rowOf(before));
}

/** What the file holds of the row an edit made this of, or null when it holds nothing of it. */
export function savedRowOf(variable: Variable): Variable | null {
    return ROWS.get(variable)?.saved ?? null;
}

/** Notes what the file holds of a row now. A secret is remembered without its value. */
export function keepSavedRow(variable: Variable, written: Variable | null): void {
    rowOf(variable).saved = written?.secret === true ? { ...written, value: '' } : written;
}
