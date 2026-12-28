import type { ChangeDiffView, ChangesListRequest } from '@mandor/ipc';
import { scopeToOrigin } from '@mandor/shell';
import { createStore, type StoreApi } from 'zustand/vanilla';

type ChangesShow = ChangesListRequest['show'];

/** What is chosen on the page. Nothing read is kept here: a hidden page holds no history. */
type ChangesPage = {
    /** The origin the choices below belong to. */
    origin: string | null;
    show: ChangesShow;
    query: string;
    view: ChangeDiffView;
    /** The change on screen; null while the newest of the list is. */
    selected: string | null;
    /** Its file on screen, by its place. */
    file: number;
    /** What was just taken back, or is on its way: a change whole, or one file of it. */
    taken: readonly string[];
    /** Counts what was taken back, so the history is read again. */
    turn: number;
    /** Another origin than the one looked at last starts with nothing chosen. */
    see: (origin: string) => void;
    setShow: (show: ChangesShow) => void;
    setQuery: (query: string) => void;
    setView: (view: ChangeDiffView) => void;
    select: (selected: string) => void;
    selectFile: (file: number) => void;
    take: (change: string, file?: number) => void;
    giveBack: (change: string, file?: number) => void;
    moved: () => void;
    reset: () => void;
};

/** How what was taken back is remembered. */
export function takenKey(change: string, file?: number): string {
    return file === undefined ? change : `${change}:${String(file)}`;
}

const FRESH = {
    origin: null,
    show: 'all',
    query: '',
    view: 'parts',
    selected: null,
    file: 0,
    taken: [],
    turn: 0,
} satisfies Partial<ChangesPage>;

export const changesPageStore: StoreApi<ChangesPage> = scopeToOrigin(
    createStore<ChangesPage>()((set, get) => ({
        ...FRESH,
        see: (origin) => {
            if (get().origin !== origin) {
                set({ ...FRESH, origin });
            }
        },
        setShow: (show) => {
            set({ show, selected: null, file: 0 });
        },
        setQuery: (query) => {
            set({ query, selected: null, file: 0 });
        },
        setView: (view) => {
            set({ view });
        },
        select: (selected) => {
            set({ selected, file: 0, taken: [] });
        },
        selectFile: (file) => {
            set({ file });
        },
        take: (change, file) => {
            const key = takenKey(change, file);

            set((state) => ({
                selected: change,
                taken: [...state.taken.filter((each) => each !== key), key],
            }));
        },
        giveBack: (change, file) => {
            const key = takenKey(change, file);

            set((state) => ({ taken: state.taken.filter((each) => each !== key) }));
        },
        moved: () => {
            set((state) => ({ turn: state.turn + 1 }));
        },
        reset: () => {
            set(FRESH);
        },
    })),
);
