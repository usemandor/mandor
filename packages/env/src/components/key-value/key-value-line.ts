import type { KeyValueMeta } from '@mandor/schema';

import type { EntryLine } from '../../lib/entry-line.js';

/** A line of a key-value table: everything an entry line keeps, plus what the columns add. */
export type KeyValueLine = EntryLine & {
    description?: string | undefined;
    meta?: KeyValueMeta | undefined;
    /**
     * Whether the document a line came from asks for it. The table draws neither this nor
     * `schema`; the line carries them so they go wherever it goes, even out of the table and back.
     */
    required?: boolean | undefined;
    /** The JSON Schema of the value as text, when the document the line came from gave one. */
    schema?: string | undefined;
    /**
     * A value the table wears masked until its row reveals it. Only a `secretable` table
     * offers the mark; a line marked in any other one is data waiting for its owner.
     */
    secret?: boolean | undefined;
};

/** A row the app adds by itself and nobody edits: what goes out either way, said plainly. */
export type KeyValueAutoLine = {
    /** The line that says why the row is there, shown beside it. */
    description?: string | undefined;
    /** The identity the row keeps while it stands. */
    id: string;
    /** True while nobody knows the value: the request computes it when it goes out. */
    calculated?: boolean | undefined;
    name: string;
    /** The name of the row of the table that takes this one out of the request. */
    overriddenBy?: string | undefined;
    /** The place of the app the row answers to, said the way the app says it. */
    follow?: { label: string } | undefined;
    /** What goes out; a value the app keeps secret arrives here already redacted. */
    value: string;
};

/** The columns a table shows, beside the key every row always carries. */
export type KeyValueColumns = {
    description: boolean;
    value: boolean;
};

export type KeyValueCell = 'description' | 'key' | 'value';

/** The cells of a row, in the order the grid lays them out: the key never moves. */
export function cellColumnsOf(columns: KeyValueColumns): readonly KeyValueCell[] {
    return [
        'key',
        ...(columns.value ? (['value'] as const) : []),
        ...(columns.description ? (['description'] as const) : []),
    ];
}

const PATCH_OF_CELL: Readonly<Record<KeyValueCell, (value: string) => Partial<KeyValueLine>>> = {
    description: (value) => ({ description: value }),
    key: (value) => ({ name: value }),
    value: (value) => ({ value }),
};

/** What writing into the empty last row turns into, per the cell that took it. */
export function patchOf(cell: KeyValueCell, value: string): Partial<KeyValueLine> {
    return PATCH_OF_CELL[cell](value);
}

/**
 * The lines with the line of `id` carried to `toIndex`, closing the gap it left. A drag asks
 * for this once per crossing; the caller keeps the array order as the only truth.
 */
export function moveKeyValueLine(
    lines: readonly KeyValueLine[],
    id: string,
    toIndex: number,
): KeyValueLine[] {
    const from = lines.findIndex((line) => line.id === id);

    if (from === -1) {
        return [...lines];
    }

    const carried = lines[from];

    if (carried === undefined) {
        return [...lines];
    }

    const bound = Math.max(0, Math.min(toIndex, lines.length - 1));
    const without = lines.filter((line) => line.id !== id);

    return [...without.slice(0, bound), carried, ...without.slice(bound)];
}
