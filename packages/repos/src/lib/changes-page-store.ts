import type {
    ChangeDetail,
    ChangeDiff,
    ChangeDiffView,
    ChangeList,
    ChangesListRequest,
} from '@mandor/ipc';
import { scopeToOrigin } from '@mandor/shell';
import { createStore, type StoreApi } from 'zustand/vanilla';

type ChangesShow = ChangesListRequest['show'];

/** The difference of one file, with what it is the difference of: they are drawn together. */
export type ShownDiff = {
    change: ChangeDetail;
    /** The place of the file in the change. */
    at: number;
    view: ChangeDiffView;
    diff: ChangeDiff;
};

/** What the page reads of main, one of each. */
export type PageReadings = { list: ChangeList; change: ChangeDetail; diff: ShownDiff };

/** The last answer for a place of the page: of which origin, to what; null when it failed. */
export type Held<T> = { of: string; key: string; value: T | null };

export type HeldReadings = { [Slot in keyof PageReadings]: Held<PageReadings[Slot]> | null };

/**
 * What is chosen on the page, and what it showed last, so it is drawn whole when it comes back.
 * Closing its tab, or looking at another origin, lets go of it all.
 */
type ChangesPage = HeldReadings & {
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
    /** Counts every time the history moved, so it is read again. */
    turn: number;
    /** Another origin than the one looked at last starts with nothing chosen. */
    see: (origin: string) => void;
    hold: <Slot extends keyof PageReadings>(
        slot: Slot,
        held: Held<PageReadings[Slot]> | null,
    ) => void;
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

/** What tells the difference of one file from another, or from the same one looked at otherwise. */
export function diffKey({ change, at, view }: Omit<ShownDiff, 'diff'>): string {
    return `${change.id}:${String(at)}:${view}`;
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
    list: null,
    change: null,
    diff: null,
} satisfies Partial<ChangesPage>;

export const changesPageStore: StoreApi<ChangesPage> = scopeToOrigin(
    createStore<ChangesPage>()((set, get) => ({
        ...FRESH,
        see: (origin) => {
            if (get().origin !== origin) {
                set({ ...FRESH, origin });
            }
        },
        hold: (slot, held) => {
            set({ [slot]: held });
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
