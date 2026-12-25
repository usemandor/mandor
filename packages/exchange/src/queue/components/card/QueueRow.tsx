import type { ImportRow } from '@mandor/ipc';
import { memo, type ComponentType } from 'react';
import { useStore } from 'zustand';

import { importRowsStore } from '../../../import/import-rows-store.js';
import { QueueDoneLine } from './QueueDoneLine.js';
import { QueueFailedLine } from './QueueFailedLine.js';
import { QueuePendingLine } from './QueuePendingLine.js';

/** How a row reads, by where it stands; the states of the dialog have no line here. */
const LINES: Partial<Record<ImportRow['state'], ComponentType<{ row: ImportRow }>>> = {
    done: QueueDoneLine,
    failed: QueueFailedLine,
    running: QueuePendingLine,
    waiting: QueuePendingLine,
};

type QueueRowProps = {
    id: string;
};

/** One document of the queue, drawn again only when it changes. */
export const QueueRow = memo(function QueueRow({ id }: QueueRowProps) {
    const row = useStore(importRowsStore, (state) => state.byId[id]);
    const Line = row === undefined ? undefined : LINES[row.state];

    if (row === undefined || Line === undefined) {
        return null;
    }

    return <Line row={row} />;
});
