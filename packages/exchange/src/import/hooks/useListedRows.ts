import type { ImportRow } from '@mandor/ipc';
import { useMemo } from 'react';
import { useStore } from 'zustand';

import { importRowsStore } from '../import-rows-store.js';

/** The states the dialog shows: once a document is queued, it belongs to the card. */
const LISTED: ReadonlySet<ImportRow['state']> = new Set(['reading', 'ready', 'unreadable']);

/** The documents the dialog lists, in the order main keeps them. */
export function useListedRows(): readonly ImportRow[] {
    const ids = useStore(importRowsStore, (state) => state.ids);
    const byId = useStore(importRowsStore, (state) => state.byId);

    return useMemo(
        () =>
            ids.flatMap((id) => {
                const row = byId[id];

                return row !== undefined && LISTED.has(row.state) ? [row] : [];
            }),
        [byId, ids],
    );
}
