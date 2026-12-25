import { useMemo } from 'react';
import { useStore } from 'zustand';

import { importRowsStore } from '../../import/import-rows-store.js';
import { queueView, type QueueView } from '../lib/queue-view.js';

/** The queue as the rows of the window have it now. */
export function useQueue(): QueueView {
    const ids = useStore(importRowsStore, (state) => state.ids);
    const byId = useStore(importRowsStore, (state) => state.byId);

    return useMemo(() => queueView(ids, byId), [byId, ids]);
}
