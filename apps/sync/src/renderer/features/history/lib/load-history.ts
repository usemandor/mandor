import type { ErrorCode } from '@mandor/ipc';

import { syncBridge } from '../../../app/sync-bridge.js';
import { historyStore } from '../history-store.js';

/** Workspaces whose first part is in flight: a second tab asks nothing and waits for it. */
const READING = new Set<string>();

/**
 * The parts older than what is here, one after another until the list is whole, so the filter
 * reads every send without the newest ones waiting for the oldest.
 */
async function loadOlder(workspaceId: string): Promise<ErrorCode | null> {
    const before = historyStore.getState().workspaces[workspaceId];
    const after = before?.older ?? null;

    if (before === undefined || after === null) {
        return null;
    }

    const result = await syncBridge.history.list({ workspaceId, after });
    const now = historyStore.getState().workspaces[workspaceId];

    // Dropped with its origin, emptied, or already brought by another reader.
    if (now?.older !== after) {
        return null;
    }

    if (!result.ok) {
        return result.error.code;
    }

    // Something left while it was read: the part may still hold it, so it is read again.
    if (now.removals === before.removals) {
        historyStore
            .getState()
            .addOlder(workspaceId, result.value.entries, result.value.next ?? null);
    }

    return loadOlder(workspaceId);
}

/**
 * Brings the list of a workspace off disk, once. After that the pushes keep it current, so
 * opening the tab again is a draw and not a read. A send that was pushed while the read was on
 * its way is newer than the read and stays on top of it.
 */
export async function loadHistory(workspaceId: string): Promise<ErrorCode | null> {
    if (historyStore.getState().workspaces[workspaceId]?.loaded === true) {
        return loadOlder(workspaceId);
    }

    if (READING.has(workspaceId)) {
        return null;
    }

    READING.add(workspaceId);

    try {
        const result = await syncBridge.history.list({ workspaceId });

        if (!result.ok) {
            return result.error.code;
        }

        const listed = new Set(result.value.entries.map((entry) => entry.id));
        const late = (historyStore.getState().workspaces[workspaceId]?.summaries ?? []).filter(
            (summary) => !listed.has(summary.id),
        );

        historyStore
            .getState()
            .setSummaries(
                workspaceId,
                [...late, ...result.value.entries],
                result.value.next ?? null,
            );
    } finally {
        READING.delete(workspaceId);
    }

    return loadOlder(workspaceId);
}
