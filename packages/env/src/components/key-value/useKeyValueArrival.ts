import { takeArrival, useArrival, type ArrivalPart } from '@mandor/shell';
import { useEffect, type RefObject } from 'react';

import type { KeyValueColumns, KeyValueLine } from './key-value-line.js';

/** The part of a tab a table paints, for a place asked for in one of its rows. */
export type KeyValuePlace = { resource: string | undefined; part: ArrivalPart };

type ArrivingTable = {
    arrival?: KeyValuePlace | undefined;
    columns: KeyValueColumns;
    lines: readonly KeyValueLine[];
    onColumnsChange: (columns: KeyValueColumns) => void;
    rootRef: RefObject<HTMLDivElement | null>;
    /** Keeps a row drawn that the window of the table would leave out. */
    setReachedId: (id: string) => void;
};

/** Selects a name where the field writes it quoted, as a call to a model does. */
function selectName(field: HTMLElement, name: string): void {
    const text = field.firstChild;
    const at = field.textContent.indexOf(`"${name}"`);

    if (text !== null && at >= 0) {
        window.getSelection()?.setBaseAndExtent(text, at + 1, text, at + 1 + name.length);
    }
}

/**
 * Takes the person to the schema of the row asked for: its column turned on, the row drawn and
 * the name of the model selected in the field. A row the table no longer has moves nothing.
 */
export function useKeyValueArrival(table: ArrivingTable): void {
    const { arrival, columns, lines, onColumnsChange, rootRef, setReachedId } = table;
    const asked = useArrival(arrival?.resource, arrival?.part ?? 'headers');

    // Every draw may be the one that brings the column or the row.
    useEffect(() => {
        const line = asked === null ? undefined : lines.find((each) => each.name === asked.row);

        if (asked === null || line === undefined) {
            return;
        }

        if (columns.schema !== true) {
            onColumnsChange({ ...columns, schema: true });

            return;
        }

        const field = rootRef.current?.querySelector<HTMLElement>(
            `[data-kv-row="${line.id}"] [data-kv-cell="schema"] [role="textbox"]`,
        );

        if (field === null || field === undefined) {
            setReachedId(line.id);

            return;
        }

        takeArrival(asked);
        field.focus();
        selectName(field, asked.name);
    });
}
