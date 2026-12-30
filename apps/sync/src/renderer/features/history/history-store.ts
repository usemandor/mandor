import type { HistorySummary } from '@mandor/schema';
import { scopeToOrigin } from '@mandor/shell';
import { createStore, type StoreApi } from 'zustand/vanilla';

import {
    EVERY_SEND,
    FAILED_SENDS,
    initialHistorySlice,
    NO_HISTORY,
    type HistorySlice,
    type WorkspaceHistory,
} from './history.slice.js';

/** Two sends are what a comparison needs, and what the picks can hold. */
const MAX_SELECTED = 2;

type HistoryActions = {
    /** Files a part older than what is here, and where the next one starts. */
    addOlder: (workspaceId: string, summaries: HistorySummary[], older: string | null) => void;
    append: (workspaceId: string, summary: HistorySummary, removed: readonly string[]) => void;
    clear: (workspaceId: string) => void;
    clearSelected: (workspaceId: string) => void;
    removeIds: (workspaceId: string, ids: readonly string[]) => void;
    reset: () => void;
    /** Narrows the list; `keeps` says which sends the new narrowing still shows. */
    setNarrowing: (
        workspaceId: string,
        narrowing: Narrowing,
        keeps: (summary: HistorySummary) => boolean,
    ) => void;
    setOpen: (workspaceId: string, id: string | null) => void;
    setSummaries: (workspaceId: string, summaries: HistorySummary[], older?: string | null) => void;
    toggleSelected: (workspaceId: string, id: string) => void;
};

type Narrowing = Pick<WorkspaceHistory, 'query' | 'show'>;

export type HistoryStore = HistoryActions & HistorySlice;
export type HistoryStoreApi = StoreApi<HistoryStore>;

/** Applies a change to one workspace; one that changes nothing leaves the state as it was. */
function updated(
    set: HistoryStoreApi['setState'],
    workspaceId: string,
    change: (history: WorkspaceHistory) => WorkspaceHistory,
): void {
    set((state) => {
        const before = state.workspaces[workspaceId] ?? NO_HISTORY;
        const after = change(before);

        return after === before
            ? state
            : { workspaces: { ...state.workspaces, [workspaceId]: after } };
    });
}

/** The picks a filter still shows: a hidden one would be deleted without being seen. */
function shownPicks(
    history: WorkspaceHistory,
    keeps: (summary: HistorySummary) => boolean,
): string[] {
    const shown = new Set(history.summaries.filter(keeps).map((summary) => summary.id));

    return history.selected.filter((id) => shown.has(id));
}

/** A request with no send left is no longer a thing to show. */
function shownStill(show: string, summaries: readonly HistorySummary[]): string {
    const special = show === EVERY_SEND || show === FAILED_SENDS;

    return special || summaries.some((summary) => summary.itemPath === show) ? show : EVERY_SEND;
}

/**
 * Keeps what still exists: a pick or an open send that left the list leaves with it, and so does
 * a filter on a request with no send left.
 */
function narrowedTo(history: WorkspaceHistory, summaries: HistorySummary[]): WorkspaceHistory {
    const ids = new Set(summaries.map((summary) => summary.id));

    return {
        ...history,
        openId: history.openId !== null && ids.has(history.openId) ? history.openId : null,
        selected: history.selected.filter((id) => ids.has(id)),
        show: shownStill(history.show, summaries),
        summaries,
    };
}

/**
 * A push can arrive twice, or after the list that already holds it: its send is added once. What
 * the limits took out of the disk to make room leaves with it, the send itself included.
 */
function withPush(
    history: WorkspaceHistory,
    summary: HistorySummary,
    removed: readonly string[],
): WorkspaceHistory {
    const known = history.summaries.some((each) => each.id === summary.id);
    const listed = known ? history.summaries : [summary, ...history.summaries];
    const kept = listed.filter((each) => !removed.includes(each.id));

    if (removed.length > 0) {
        return { ...narrowedTo(history, kept), removals: history.removals + 1 };
    }

    return known ? history : narrowedTo(history, kept);
}

/** A send a push brought may be in the older part too: it is listed once. */
function withOlder(history: WorkspaceHistory, summaries: HistorySummary[]): HistorySummary[] {
    const known = new Set(history.summaries.map((summary) => summary.id));

    return [...history.summaries, ...summaries.filter((summary) => !known.has(summary.id))];
}

function actionsFor(set: HistoryStoreApi['setState']): HistoryActions {
    const actions: HistoryActions = {
        addOlder: (workspaceId, summaries, older) => {
            updated(set, workspaceId, (history) => ({
                ...history,
                older,
                summaries: withOlder(history, summaries),
            }));
        },
        append: (workspaceId, summary, removed) => {
            updated(set, workspaceId, (history) => withPush(history, summary, removed));
        },
        clear: (workspaceId) => {
            updated(set, workspaceId, (history) => ({
                ...narrowedTo(history, []),
                older: null,
            }));
        },
        clearSelected: (workspaceId) => {
            updated(set, workspaceId, (history) => ({ ...history, selected: [] }));
        },
        removeIds: (workspaceId, ids) => {
            updated(set, workspaceId, (history) => ({
                ...narrowedTo(
                    history,
                    history.summaries.filter((summary) => !ids.includes(summary.id)),
                ),
                removals: history.removals + 1,
            }));
        },
        reset: () => {
            set({ ...initialHistorySlice(), ...actions }, true);
        },
        setNarrowing: (workspaceId, narrowing, keeps) => {
            updated(set, workspaceId, (history) => ({
                ...history,
                ...narrowing,
                selected: shownPicks(history, keeps),
            }));
        },
        setOpen: (workspaceId, openId) => {
            updated(set, workspaceId, (history) => ({ ...history, openId }));
        },
        setSummaries: (workspaceId, summaries, older = null) => {
            updated(set, workspaceId, (history) => ({
                ...narrowedTo(history, summaries),
                loaded: true,
                older,
            }));
        },
        /** A third pick takes the place of the oldest one: choosing is replacing, never refusing. */
        toggleSelected: (workspaceId, id) => {
            updated(set, workspaceId, (history) => ({
                ...history,
                selected: history.selected.includes(id)
                    ? history.selected.filter((each) => each !== id)
                    : [...history.selected, id].slice(-MAX_SELECTED),
            }));
        },
    };

    return actions;
}

export function createHistoryStore(): HistoryStoreApi {
    return createStore<HistoryStore>()((set) => ({
        ...initialHistorySlice(),
        ...actionsFor(set),
    }));
}

export const historyStore = scopeToOrigin(createHistoryStore());
