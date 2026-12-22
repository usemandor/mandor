import type { RequestLine } from '@mandor/schema';

import { nextLineId, type EntryLine } from '../../lib/entry-line.js';

/** A line of the table, with the contract its document gave it when it has one. */
type BulkLine = EntryLine & Pick<RequestLine, 'required' | 'schema'>;

/** A table line as the matcher reads a row, carrying the line itself so nothing the table keeps is lost. */
type BulkRow<T extends BulkLine> = RequestLine & { line: T };

/** The lines of a table as rows to match the bulk text against. */
export function bulkRowsOf<T extends BulkLine>(lines: readonly T[]): BulkRow<T>[] {
    return lines.map((line) => ({
        enabled: !line.disabled,
        key: line.name,
        line,
        required: line.required,
        schema: line.schema,
        value: line.value,
    }));
}

function isBulkRow(row: RequestLine): row is BulkRow<BulkLine> {
    return 'line' in row;
}

/** The line a matched row says: the line it was, or the same one when the text changed nothing. */
function spelledLine(row: BulkRow<BulkLine>): BulkLine {
    const { line } = row;

    if (line.name === row.key && line.value === row.value && line.disabled === !row.enabled) {
        return line;
    }

    const written = { ...line, disabled: !row.enabled, name: row.key, value: row.value };

    if (line.required === row.required && line.schema === row.schema) {
        return written;
    }

    // Said, even when it is nothing: a contract left behind must not come back from the owner.
    return { ...written, required: row.required, schema: row.schema };
}

/**
 * The identity of a row that is not one standing in the table: a row brought back keeps its own
 * unless a line of the table holds it, and a row the text made takes one no line of the table
 * holds, standing or gone. A row never takes the id of a line that stood, even one that just
 * left, because the owner finds what a line carries by the id it was drawn under.
 */
function idOf(row: RequestLine, taken: ReadonlySet<string>, table: readonly EntryLine[]): string {
    if (isBulkRow(row) && !taken.has(row.line.id)) {
        return row.line.id;
    }

    return nextLineId([...table, ...Array.from(taken, (id) => ({ id }))]);
}

/**
 * The lines the matched rows are. The ones that stood keep their identity; the ones brought back
 * from `gone` and the new ones are given one no line of the table holds, so no two lines answer
 * to the same id.
 */
export function bulkLinesOf(
    rows: readonly RequestLine[],
    standing: readonly EntryLine[],
    gone: readonly EntryLine[],
): EntryLine[] {
    const stood: ReadonlySet<EntryLine> = new Set(standing);
    const taken = new Set(standing.map((line) => line.id));
    const table = [...standing, ...gone];

    return rows.map((row) => {
        if (isBulkRow(row) && stood.has(row.line)) {
            return spelledLine(row);
        }

        const id = idOf(row, taken, table);

        taken.add(id);

        if (!isBulkRow(row)) {
            return { disabled: !row.enabled, id, name: row.key, value: row.value };
        }

        const said = spelledLine(row);

        return said.id === id ? said : { ...said, id };
    });
}
