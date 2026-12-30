import type { ChangeList, ChangeSummary } from '@mandor/ipc';
import { bridge } from '@mandor/shell';
import { useEffect, useRef } from 'react';
import { useStore } from 'zustand';

import { changesPageStore, type Held } from '../lib/changes-page-store.js';
import { type FollowedHistory, followHistory } from '../lib/follow-history.js';

/** How long the typing has to stop before the history is asked about it. */
const TYPING_MS = 150;

export type ChangeListing = {
    rows: readonly ChangeSummary[];
    /** Null for an origin that syncs with none, and until the first answer. */
    pending: number | null;
    status: 'reading' | 'ready' | 'failed';
    /** Reads the next page, when there is one and none is on its way. */
    more: () => void;
    retry: () => void;
};

/**
 * The history of an origin, a page at a time, read while the page is on screen. What was read
 * last stays in the store of the page, so one that comes back is drawn whole at once.
 */
export function useChangeList(originId: string): ChangeListing {
    const show = useStore(changesPageStore, (state) => state.show);
    const query = useStore(changesPageStore, (state) => state.query);
    const held = useStore(changesPageStore, (state) => state.list);
    const followed = useRef<FollowedHistory>(undefined);
    const own = held?.of === originId ? held : null;

    useEffect(() => {
        const history = followHistory({ id: originId, show, query }, query === '' ? 0 : TYPING_MS);

        followed.current = history;

        return history.stop;
    }, [originId, show, query]);

    useEffect(() => bridge.changes.onMoved(changesPageStore.getState().moved), []);

    return {
        rows: own?.value?.changes ?? [],
        pending: own?.value?.pending ?? null,
        status: statusOf(own),
        more: () => {
            followed.current?.more();
        },
        retry: changesPageStore.getState().moved,
    };
}

function statusOf(held: Held<ChangeList> | null): ChangeListing['status'] {
    if (held === null) {
        return 'reading';
    }

    return held.value === null ? 'failed' : 'ready';
}
