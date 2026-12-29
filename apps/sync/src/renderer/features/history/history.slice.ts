import type { HistorySummary } from '@mandor/schema';

/** What the history of one workspace keeps while the window is open. */
export type WorkspaceHistory = {
    /** Whether the list was read from disk, so «nothing yet» never shows before the answer. */
    loaded: boolean;
    /** The send the detail shows. */
    openId: string | null;
    /** What is typed to narrow the list. */
    query: string;
    /** The sends picked to compare or delete: never more than two. */
    selected: string[];
    /** Every send, the failed ones, or those of one request, named by its path. */
    show: string;
    /** Newest first, as the list gives them and as a push adds them. */
    summaries: HistorySummary[];
};

export type HistorySlice = {
    /** Filed under the workspace, so switching one and coming back finds the list as it was. */
    workspaces: Record<string, WorkspaceHistory>;
};

/** The values of `show` that name no request: a request path never holds a star or a bang. */
export const EVERY_SEND = '*';
export const FAILED_SENDS = '!';

/** One value for every workspace that was never opened, so reading it never repaints. */
export const NO_HISTORY: WorkspaceHistory = {
    loaded: false,
    openId: null,
    query: '',
    selected: [],
    show: EVERY_SEND,
    summaries: [],
};

export function initialHistorySlice(): HistorySlice {
    return { workspaces: {} };
}
