import { createStore } from 'zustand/vanilla';

type QueueState = {
    /** The card was put away; the status line brings it back. */
    hidden: boolean;
    /** The row of the card the keyboard was left on. */
    line: string | null;
    /** Documents sent as a workspace of their own, which opens when each lands. */
    opening: ReadonlySet<string>;
};

type QueueActions = {
    flip: () => void;
    setLine: (id: string) => void;
    /** A new start brings the card out again. */
    started: (ids: readonly string[], intoWorkspace: boolean) => void;
    opened: (id: string) => void;
};

// store-scope: window — the queue goes on whatever origin or workspace is on screen.
export const queueStore = createStore<QueueActions & QueueState>()((set) => ({
    hidden: false,
    line: null,
    opening: new Set<string>(),
    flip: () => {
        set((state) => ({ hidden: !state.hidden }));
    },
    setLine: (line) => {
        set({ line });
    },
    started: (ids, intoWorkspace) => {
        set((state) => ({
            hidden: false,
            line: null,
            opening: new Set([...state.opening, ...(intoWorkspace ? ids : [])]),
        }));
    },
    opened: (id) => {
        set((state) => ({ opening: new Set([...state.opening].filter((each) => each !== id)) }));
    },
}));
