import type { TableColumn } from '@mandor/ui';

import { cellColumnsOf, type KeyValueCell, type KeyValueColumns } from './key-value-line.js';

/** The handle and the switch: as wide as the control each one holds, on every row. */
const HANDLE_COLUMN: TableColumn = { id: 'handle', kind: 'fixed', size: 'handle' };
const CHECK_COLUMN: TableColumn = { id: 'check', kind: 'fixed', size: 'check' };

/**
 * The share each column of text starts with: the description reads longest, the value least. Each
 * narrows far, so the last one keeps room for the commands of the head in the smallest window.
 */
const CELL_COLUMNS: Readonly<Record<KeyValueCell, TableColumn>> = {
    contentType: { id: 'contentType', kind: 'fluid', min: 'sm', weight: 0.8 },
    description: { id: 'description', kind: 'fluid', min: 'sm', weight: 1.2 },
    key: { id: 'key', kind: 'fluid', min: 'sm', weight: 1.1 },
    schema: { id: 'schema', kind: 'fluid', min: 'sm', weight: 1.1 },
    value: { id: 'value', kind: 'fluid', min: 'sm', weight: 1 },
};

/** The key of a part carries its kind at its end: the column keeps room for the name beside it. */
const PART_KEY_COLUMN: TableColumn = { id: 'key', kind: 'fluid', min: 'md', weight: 1.3 };

/** The tracks of the table for the columns in force; a table with no switch has no track for it. */
export function tableColumnsOf(
    columns: KeyValueColumns,
    checkable = true,
    multipart = false,
): readonly TableColumn[] {
    const cells = multipart ? { ...CELL_COLUMNS, key: PART_KEY_COLUMN } : CELL_COLUMNS;

    return [
        HANDLE_COLUMN,
        ...(checkable ? [CHECK_COLUMN] : []),
        ...cellColumnsOf(columns).map((cell) => cells[cell]),
    ];
}
