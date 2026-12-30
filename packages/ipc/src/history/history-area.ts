import type { HistoryEntry, HistorySummary } from '@mandor/schema';

import type { Empty, Result } from '../result/result.js';
import type { HistoryAppendedPush } from './history-appended.js';
import type { HistoryConfigureRequest } from './history-configure.js';
import type { HistoryDeleteRequest } from './history-delete.js';
import type { HistoryDraft } from './history-draft.js';
import type { HistoryListRequest } from './history-list.js';
import type { HistoryPrunedPush } from './history-pruned.js';
import type { HistoryReadRequest } from './history-read.js';

/**
 * The history of the sends of a workspace: list the rows, read one send in full, open one again,
 * delete, how much of it to keep, and the pushes that say one was written or some left. Only Sync serves
 * it, so it sits beside its channels.
 */
export type HistoryArea = {
    /** Rows of the history of one workspace, newest first. */
    list: (
        input: HistoryListRequest,
    ) => Promise<Result<{ entries: HistorySummary[]; next?: string | undefined }>>;
    /** One send in full: the request that left and what came back. */
    read: (input: HistoryReadRequest) => Promise<Result<HistoryEntry>>;
    /** One send as a request to open again, with no secret value in it. */
    draft: (input: HistoryReadRequest) => Promise<Result<HistoryDraft>>;
    /** Deletes the sends named, or all of them. */
    remove: (input: HistoryDeleteRequest) => Promise<Result<Empty>>;
    /** How much is kept from now on, applied to the open origin at once. */
    configure: (input: HistoryConfigureRequest) => Promise<Result<Empty>>;
    onAppended: (handler: (push: HistoryAppendedPush) => void) => () => void;
    onPruned: (handler: (push: HistoryPrunedPush) => void) => () => void;
};
