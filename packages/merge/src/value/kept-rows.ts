/** Two rows standing where one was asked about: a list takes them one after the other. */
export class KeptRows {
    constructor(readonly rows: readonly unknown[]) {}
}

/** What a place in a list holds once answered: nothing, one row or the two that were kept. */
export function keptRows(value: unknown): readonly unknown[] {
    if (value instanceof KeptRows) {
        return value.rows;
    }

    return value === undefined ? [] : [value];
}
