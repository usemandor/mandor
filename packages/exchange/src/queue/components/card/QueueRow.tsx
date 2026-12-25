import type { ImportRow } from '@mandor/ipc';
import { memo, type ComponentType } from 'react';
import { useStore } from 'zustand';

import { importRowsStore } from '../../../import/import-rows-store.js';
import { QueueDoneLine } from './QueueDoneLine.js';
import { QueueFailedLine } from './QueueFailedLine.js';
import { QueuePendingLine } from './QueuePendingLine.js';

type LineProps = { row: ImportRow; stop: boolean };

/** How a row reads, by where it stands; the states of the dialog have no line here. */
const LINES: Partial<Record<ImportRow['state'], ComponentType<LineProps>>> = {
    done: QueueDoneLine,
    failed: QueueFailedLine,
    running: QueuePendingLine,
    waiting: QueuePendingLine,
};

type QueueRowProps = {
    /** How many documents the list has, drawn or not. */
    count: number;
    id: string;
    index: number;
    measure: (node: Element | null) => void;
    /** How far from the top of the list it stands. */
    start: number;
    /** Whether the tabulator stops at what it has to press. */
    stop: boolean;
};

/** One document of the queue where it stands in the list, drawn again only when it changes. */
export const QueueRow = memo(function QueueRow({
    count,
    id,
    index,
    measure,
    start,
    stop,
}: QueueRowProps) {
    const row = useStore(importRowsStore, (state) => state.byId[id]);
    const Line = row === undefined ? undefined : LINES[row.state];

    if (row === undefined || Line === undefined) {
        return null;
    }

    return (
        <li
            aria-posinset={index + 1}
            aria-setsize={count}
            data-index={index}
            data-offset={`${String(start)}px`}
            data-part="queue-row"
            data-state={row.state}
            ref={measure}
        >
            <Line row={row} stop={stop} />
        </li>
    );
});
