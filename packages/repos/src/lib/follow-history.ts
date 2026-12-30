import type { ChangeList, ChangesListRequest } from '@mandor/ipc';
import { bridge, fireAndForget } from '@mandor/shell';

import { changesPageStore } from './changes-page-store.js';
import { letGoIfSlow } from './let-go-if-slow.js';
import { joined, readFromTop } from './read-history.js';

/** How many rows a page of the history carries. */
const PAGE = 100;

/**
 * What a read asked for in the middle of another waits once that one is in: an agent that saves
 * without pause has the history read time and again, and the rows asked for go in between.
 */
const BREATH_MS = 1000;

/** Which history: the one of an origin, by what narrows it. */
export type HistoryAsked = Pick<ChangesListRequest, 'id' | 'show' | 'query'>;

export type FollowedHistory = {
    /** Reads the next page, when there is one and nothing is being read. */
    more: () => void;
    stop: () => void;
};

/** What tells a history from another one, or from the same one narrowed otherwise. */
function historyKey({ id, show, query }: HistoryAsked): string {
    return `${id}\n${show}\n${query}`;
}

/**
 * Keeps a history read in the store of the page: after `wait`, and again each time it moves. One
 * read at a time, and every one that ends is shown: what moves meanwhile asks for another after
 * it and never drops it, or a history that moves faster than it is read would never be seen.
 */
export function followHistory(asked: HistoryAsked, wait: number): FollowedHistory {
    const key = historyKey(asked);
    const inTime = letGoIfSlow('list', key);
    let live = true;
    let busy = false;
    let moved = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    function pageHeld(): ChangeList | null {
        const { list } = changesPageStore.getState();

        return list?.key === key ? list.value : null;
    }

    function readIn(ms: number): void {
        timer = setTimeout(() => {
            timer = undefined;
            again();
        }, ms);
    }

    async function oneAtATime(work: () => Promise<void>): Promise<void> {
        busy = true;

        try {
            await work();
        } finally {
            busy = false;

            if (live && moved) {
                moved = false;
                readIn(BREATH_MS);
            }
        }
    }

    function show(value: ChangeList | null): void {
        inTime();

        if (live) {
            changesPageStore.getState().hold('list', { of: asked.id, key, value });
        }
    }

    /** As many rows as were read of the same history, so whoever reads it keeps their place. */
    async function readAll(): Promise<void> {
        const wanted = Math.max(PAGE, pageHeld()?.changes.length ?? 0);
        const page = await readFromTop(
            (limit, from) => bridge.changes.list({ ...asked, limit, from }),
            wanted,
            () => live,
        );

        show(page);
    }

    async function readNext(page: ChangeList, from: ChangesListRequest['from']): Promise<void> {
        const next = await bridge.changes.list({ ...asked, limit: PAGE, from });

        if (next.ok) {
            show(joined(page, next.value));
        }
    }

    function again(): void {
        if (busy) {
            moved = true;

            return;
        }

        // One on its way already reads what just moved.
        if (timer === undefined) {
            fireAndForget(oneAtATime(readAll));
        }
    }

    const unsubscribe = changesPageStore.subscribe((state, before) => {
        if (state.turn > before.turn) {
            again();
        }
    });

    readIn(wait);

    return {
        more: () => {
            const page = pageHeld();

            if (page?.next && !busy) {
                const from = page.next;

                fireAndForget(oneAtATime(() => readNext(page, from)));
            }
        },
        stop: () => {
            live = false;
            clearTimeout(timer);
            inTime();
            unsubscribe();
        },
    };
}
