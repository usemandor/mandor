import { createStore } from 'zustand/vanilla';

import { nextStart } from '../card/lib/next-start.js';

type QueueState = {
    /** The card was put away; the status line brings it back. */
    hidden: boolean;
    /** The row of the card the keyboard was left on. */
    line: string | null;
    /** The documents of each start that lands away: the first to land opens its workspace. */
    opening: readonly ReadonlySet<string>[];
    /** When the last start was, against the other cards of the corner. */
    since: number;
};

type QueueActions = {
    flip: () => void;
    setLine: (id: string) => void;
    /** A new start brings the card out again. */
    started: (ids: readonly string[], landsElsewhere: boolean) => void;
    /** The workspace of a document was opened, once for all that were sent with it. */
    opened: (id: string) => void;
};

// store-scope: window — the queue goes on whatever origin or workspace is on screen.
export const queueStore = createStore<QueueActions & QueueState>()((set) => ({
    hidden: false,
    line: null,
    opening: [],
    since: 0,
    flip: () => {
        set((state) => ({ hidden: !state.hidden }));
    },
    setLine: (line) => {
        set({ line });
    },
    started: (ids, landsElsewhere) => {
        set((state) => ({
            hidden: false,
            line: null,
            since: nextStart(),
            opening: landsElsewhere ? [...state.opening, new Set(ids)] : state.opening,
        }));
    },
    opened: (id) => {
        set((state) => ({ opening: state.opening.filter((ids) => !ids.has(id)) }));
    },
}));
