import type { ConflictDetail, ConflictPick, ConflictSummary } from '@mandor/ipc';
import { scopeToOrigin } from '@mandor/shell';
import { createStore, type StoreApi } from 'zustand/vanilla';

/** One side picked, with the stamp of the question it was picked over. */
type StoredPick = { pick: ConflictPick; over: string };

export type FilePicks = Readonly<Record<string, StoredPick>>;

type ConflictsPage = {
    /** Every file the page has listed while its tab lives, the answered ones included. */
    known: readonly ConflictSummary[];
    /** What was picked, by file and by unit. It outlives changing file or tab. */
    picks: Record<string, FilePicks>;
    /** The last reading of each file, which is what an answered one goes on showing. */
    details: Record<string, ConflictDetail>;
    /** The files whose answer is on its way: the page shows them answered already. */
    sent: readonly string[];
    /** Whether the file reads as it will be written instead of side by side. */
    resultView: boolean;
    /** Takes in the files that wait for an answer: the new ones join, the listed ones refresh. */
    see: (open: readonly ConflictSummary[]) => void;
    /** Picks a side for some units of a file at once. */
    choose: (id: string, units: readonly string[], pick: ConflictPick) => void;
    /** Takes back what was picked for some units. */
    clear: (id: string, units: readonly string[]) => void;
    remember: (detail: ConflictDetail) => void;
    hold: (id: string) => void;
    release: (id: string) => void;
    setResultView: (resultView: boolean) => void;
    /** Lets go of the files that are answered; what still waits keeps its picks. */
    forget: (open: readonly ConflictSummary[]) => void;
};

function joined(
    known: readonly ConflictSummary[],
    open: readonly ConflictSummary[],
): ConflictSummary[] {
    const fresh = new Map(open.map((summary) => [summary.id, summary]));
    const listed = known.map((summary) => fresh.get(summary.id) ?? summary);
    const ids = new Set(known.map((summary) => summary.id));

    return [...listed, ...open.filter((summary) => !ids.has(summary.id))];
}

function without<Value>(
    record: Readonly<Record<string, Value>>,
    keys: readonly string[],
): Record<string, Value> {
    const gone = new Set(keys);

    return Object.fromEntries(Object.entries(record).filter(([key]) => !gone.has(key)));
}

/** The stamp of a unit as the file last read asks it; none says the file was not read. */
function stampOf(detail: ConflictDetail | undefined, unit: string): string {
    return detail?.units.find((each) => each.id === unit)?.stamp ?? '';
}

export const conflictsPageStore: StoreApi<ConflictsPage> = scopeToOrigin(
    createStore<ConflictsPage>()((set) => ({
        known: [],
        picks: {},
        details: {},
        sent: [],
        resultView: false,
        see: (open) => {
            set((state) => ({ known: joined(state.known, open) }));
        },
        choose: (id, units, pick) => {
            set((state) => {
                const detail = state.details[id];
                const chosen = units.map((unit): [string, StoredPick] => [
                    unit,
                    { pick, over: stampOf(detail, unit) },
                ]);

                return {
                    picks: {
                        ...state.picks,
                        [id]: { ...state.picks[id], ...Object.fromEntries(chosen) },
                    },
                };
            });
        },
        clear: (id, units) => {
            set((state) => ({
                picks: { ...state.picks, [id]: without(state.picks[id] ?? {}, units) },
            }));
        },
        remember: (detail) => {
            set((state) => ({ details: { ...state.details, [detail.id]: detail } }));
        },
        hold: (id) => {
            set((state) => ({ sent: [...state.sent, id] }));
        },
        release: (id) => {
            set((state) => ({ sent: state.sent.filter((each) => each !== id) }));
        },
        setResultView: (resultView) => {
            set({ resultView });
        },
        forget: (open) => {
            set((state) => {
                const waiting = new Set(open.map((summary) => summary.id));
                const answered = state.known.filter((summary) => !waiting.has(summary.id));
                const ids = answered.map((summary) => summary.id);

                return {
                    known: state.known.filter((summary) => waiting.has(summary.id)),
                    picks: without(state.picks, ids),
                    details: without(state.details, ids),
                };
            });
        },
    })),
);
