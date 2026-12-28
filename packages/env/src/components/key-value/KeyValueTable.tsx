import { Table } from '@mandor/ui';
import { type ReactNode, type RefObject, useMemo } from 'react';

import type { KeyValueColumns } from './key-value-line.js';
import { KeyValueAutoRows } from './KeyValueAutoRows.js';
import { KeyValueBulk } from './KeyValueBulk.js';
import { KeyValueGhostRow } from './KeyValueGhostRow.js';
import { KeyValueHead } from './KeyValueHead.js';
import { KeyValueLines } from './KeyValueLines.js';
import { KeyValueTableContext } from './key-value-context.js';
import { tableColumnsOf } from './key-value-table-columns.js';
import { KeyValueToolbar } from './KeyValueToolbar.js';
import { KeyValueTools } from './KeyValueTools.js';
import { useGrownCell } from './useGrownCell.js';
import { useKeyValueTableState, type KeyValueTableOptions } from './useKeyValueTableState.js';

type KeyValueState = ReturnType<typeof useKeyValueTableState>;

type KeyValueBodyProps = Pick<KeyValueState, 'bulkDraft' | 'changeBulk'> & {
    bulk: boolean;
    checkable: boolean;
    columns: KeyValueColumns;
    multipart: boolean;
    rowsRef: RefObject<HTMLTableSectionElement | null>;
    title: string;
};

/**
 * The table of pairs: query and header params, the fields of a body, the entries of an
 * environment - anywhere the answer is many lines of key, value and whether it goes out.
 *
 * One anatomy serves them all, and the extras are data, never another table: names to
 * suggest while a key is written, rows the app adds by itself. A table given none of them is
 * the plain one — the same rows born from the empty last row, walked with the tabulator,
 * carried by the handle, said in one bulk text.
 */
export function KeyValueTable({
    title,
    ...options
}: KeyValueTableOptions & {
    /** The name the toolbar carries: what the table is a table of. */
    title: string;
}): ReactNode {
    const { bulkDraft, changeBulk, context, gridColumns, rootRef, rowsRef } = useKeyValueTableState(
        options,
        title,
    );

    return (
        <KeyValueTableContext.Provider value={context}>
            <div
                className="@container flex min-h-0 flex-col gap-gap-tight"
                data-kv-stacked={context.stacked || undefined}
                data-part="key-value-table"
                ref={rootRef}
            >
                <KeyValueToolbar title={title} />
                <KeyValueBody
                    bulk={context.bulk}
                    bulkDraft={bulkDraft}
                    checkable={context.checkable}
                    columns={gridColumns}
                    multipart={context.multipart}
                    rowsRef={rowsRef}
                    changeBulk={changeBulk}
                    title={title}
                />
            </div>
        </KeyValueTableContext.Provider>
    );
}

function KeyValueBody({
    bulk,
    bulkDraft,
    changeBulk,
    checkable,
    columns,
    multipart,
    rowsRef,
    title,
}: KeyValueBodyProps) {
    const tableColumns = useMemo(
        () => tableColumnsOf(columns, checkable, multipart),
        [checkable, columns, multipart],
    );

    const grown = useGrownCell(rowsRef);

    if (bulk) {
        return (
            <div className="flex min-h-0 flex-col border border-border-chrome">
                {/* band-policy: head-tools — the tools keep the place they hold over the end of
                    the head while the rows are on. */}
                <div
                    className="flex h-control items-center justify-end gap-gap-tight border-b border-border-subtle px-gap-tight"
                    data-part="key-value-bulk-tools"
                >
                    <KeyValueTools />
                </div>
                <KeyValueBulk draft={bulkDraft} onDraftChange={changeBulk} />
            </div>
        );
    }

    return (
        <Table columns={tableColumns} label={title} rowHover={false}>
            <KeyValueHead columns={columns} />
            <tbody
                data-part="key-value-rows"
                onBlur={grown.onBlur}
                onFocusCapture={grown.onFocusCapture}
                ref={rowsRef}
            >
                <KeyValueAutoRows />
                <KeyValueLines />
                <KeyValueGhostRow />
            </tbody>
        </Table>
    );
}
