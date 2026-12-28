import type { ChangeList, ChangeSummary } from '@mandor/ipc';
import { bridge, fireAndForget, useRepoChanged } from '@mandor/shell';
import { useEffect, useRef, useState } from 'react';
import { useStore } from 'zustand';

import { changesPageStore } from '../lib/changes-page-store.js';
import { joined, readFromTop } from '../lib/read-history.js';

/** How many rows a page of the history carries. */
const PAGE = 100;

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

/** What was read, of which origin, and under which `key`: that origin, filter and words. */
type Held = { of: string; key: string; page: ChangeList | null };

/** The history of an origin, a page at a time. Kept only while the page is on screen. */
export function useChangeList(originId: string): ChangeListing {
    const show = useStore(changesPageStore, (state) => state.show);
    const query = useStore(changesPageStore, (state) => state.query);
    const turn = useStore(changesPageStore, (state) => state.turn);
    const [held, setHeld] = useState<Held>();
    /** What `held` says, for what runs between two draws. */
    const latest = useRef<Held>(undefined);
    /** Which read is the last asked for: an answer of an older one is dropped. */
    const asked = useRef(0);
    /** Whether that read is still on its way: no page is added until it is in. */
    const reading = useRef(false);
    /** The read a next page is on its way for, or 0. */
    const adding = useRef(0);
    const own = held?.of === originId ? held : undefined;
    const key = `${originId}\n${show}\n${query}`;

    useEffect(() => {
        const read = ++asked.current;

        reading.current = true;

        const timer = setTimeout(
            () => {
                const history = readFromTop(
                    (limit, from) =>
                        bridge.changes.list({ id: originId, show, query, limit, from }),
                    wantedRows(latest.current, key),
                    () => read === asked.current,
                );

                fireAndForget(
                    history.then((page) => {
                        if (read !== asked.current) {
                            return;
                        }

                        reading.current = false;
                        latest.current = { of: originId, key, page };
                        setHeld(latest.current);
                    }),
                );
            },
            query === '' ? 0 : TYPING_MS,
        );

        return () => {
            clearTimeout(timer);
        };
    }, [originId, show, query, turn, key]);

    useEffect(() => bridge.changes.onMoved(changesPageStore.getState().moved), []);
    useRepoChanged(() => true, changesPageStore.getState().moved);

    function more(): void {
        const page = pageOf(latest.current, key);
        const read = asked.current;

        if (!page?.next || reading.current || adding.current === read) {
            return;
        }

        adding.current = read;
        fireAndForget(
            bridge.changes
                .list({ id: originId, show, query, limit: PAGE, from: page.next })
                .then((result) => {
                    if (read !== asked.current) {
                        return;
                    }

                    adding.current = 0;

                    if (result.ok) {
                        latest.current = { of: originId, key, page: joined(page, result.value) };
                        setHeld(latest.current);
                    }
                }),
        );
    }

    return {
        rows: own?.page?.changes ?? [],
        pending: own?.page?.pending ?? null,
        status: statusOf(own),
        more,
        retry: changesPageStore.getState().moved,
    };
}

/** As many rows as were read of the same history, so whoever reads it keeps their place. */
function wantedRows(held: Held | undefined, key: string): number {
    return Math.max(PAGE, pageOf(held, key)?.changes.length ?? 0);
}

function pageOf(held: Held | undefined, key: string): ChangeList | null {
    return held?.key === key ? held.page : null;
}

function statusOf(held: Held | undefined): ChangeListing['status'] {
    if (held === undefined) {
        return 'reading';
    }

    return held.page === null ? 'failed' : 'ready';
}
