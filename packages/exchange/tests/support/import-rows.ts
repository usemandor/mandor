import type { ImportRow } from '@mandor/ipc';

/** A row of the list of documents as main tells it: ready to import unless the test says else. */
export function importRow(id: string, patch: Partial<ImportRow> = {}): ImportRow {
    return {
        id,
        file: `${id}.json`,
        name: id,
        state: 'ready',
        format: 'Postman',
        holds: 'collection',
        here: false,
        notes: [],
        written: null,
        problem: null,
        landed: null,
        ...patch,
    };
}
