import { rootedHandler, type HandlerIpc } from '@mandor/host';
import {
    CHANNELS,
    failure,
    historyConfigureRequestSchema,
    historyDeleteRequestSchema,
    historyListRequestSchema,
    historyReadRequestSchema,
    success,
    type Channel,
} from '@mandor/ipc';
import { historySummaryOf } from '@mandor/schema';
import { deleteHistory, type ReadSecretValue } from '@mandor/runner';
import { readHistoryEntry, shapeHistory } from '@mandor/store-fs';

import { historyDraftOf } from './draft-of.js';
import type { HistoryRetention } from './history-retention.js';
import type { HistorySweep } from './history-sweep.js';

const CHANNEL_LIST: Channel[] = [
    CHANNELS.historyList,
    CHANNELS.historyRead,
    CHANNELS.historyDraft,
    CHANNELS.historyDelete,
    CHANNELS.historyConfigure,
];

const listHistoryChannel = rootedHandler(historyListRequestSchema, async (root, input) => {
    const rows = await shapeHistory(root, input.workspaceId, historySummaryOf);
    const entries =
        input.itemPath === undefined ? rows : rows.filter((row) => row.itemPath === input.itemPath);

    return { entries };
});

const readHistoryChannel = rootedHandler(historyReadRequestSchema, (root, input) =>
    readHistoryEntry(root, input.workspaceId, input.id),
);

const deleteHistoryChannel = rootedHandler(historyDeleteRequestSchema, async (root, input) => {
    await deleteHistory(root, input);

    return {};
});

/** A send as a request again: main reads it and names its secrets before the window sees it. */
function draftHistoryChannel(readSecret: ReadSecretValue) {
    return rootedHandler(historyReadRequestSchema, async (root, input, repo) => {
        const entry = await readHistoryEntry(root, input.workspaceId, input.id);

        return historyDraftOf({ root, repo, readSecret }, entry);
    });
}

/** How much is kept, chosen by the window and applied to the open origin without its waiting. */
export type HistoryKeeping = { retention: HistoryRetention; sweep: HistorySweep };

/**
 * The channels of the history: list the sends, read one or open it again, delete some or all, and
 * take how much of it the person keeps. The choice needs no origin open: it holds for every one.
 */
export function registerHistoryHandlers(
    ipc: HandlerIpc,
    { retention, sweep }: HistoryKeeping,
    readSecret: ReadSecretValue,
): () => void {
    const draftChannel = draftHistoryChannel(readSecret);

    ipc.handle(CHANNELS.historyList, (_event, raw) => listHistoryChannel(raw));
    ipc.handle(CHANNELS.historyRead, (_event, raw) => readHistoryChannel(raw));
    ipc.handle(CHANNELS.historyDraft, (_event, raw) => draftChannel(raw));
    ipc.handle(CHANNELS.historyDelete, (_event, raw) => deleteHistoryChannel(raw));
    ipc.handle(CHANNELS.historyConfigure, (_event, raw) => {
        const request = historyConfigureRequestSchema.safeParse(raw);

        if (!request.success) {
            return Promise.resolve(failure('bad-request', request.error.message));
        }

        retention.choose(request.data);
        void sweep();

        return Promise.resolve(success({}));
    });

    return () => {
        CHANNEL_LIST.forEach((channel) => {
            ipc.removeHandler(channel);
        });
    };
}
