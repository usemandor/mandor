import type { ErrorCode, HistoryDraft, HistoryReadRequest } from '@mandor/ipc';

import { syncBridge } from '../../../app/sync-bridge.js';

type Answers = {
    open: (draft: HistoryDraft) => void;
    refuse: (code: ErrorCode) => void;
};

/** Asks main for a send as a request again, its secrets already named, and hands it over. */
export async function openSentDraft(
    asked: HistoryReadRequest,
    { open, refuse }: Answers,
): Promise<void> {
    const result = await syncBridge.history.draft(asked);

    if (!result.ok) {
        refuse(result.error.code);

        return;
    }

    open(result.value);
}
