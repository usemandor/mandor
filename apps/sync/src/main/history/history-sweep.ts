import { activeRepo, pushToWindow, type AppHandlerContext } from '@mandor/host';
import { CHANNELS } from '@mandor/ipc';
import { historyWorkspaceIds } from '@mandor/store-fs';

import type { HistoryRetention } from './history-retention.js';
import { pruneHistory } from './prune-history.js';

/** Applies the limits to the open origin in the background. Settled once it has. */
export type HistorySweep = () => Promise<void>;

/** One sweep: the origin it began in, and whether a newer one has taken its place. */
type Pass = { root: string; stale: () => boolean };

function warn(context: AppHandlerContext, error: unknown): void {
    context.logger.log('warn', `history: ${error instanceof Error ? error.message : 'failed'}`);
}

/**
 * Holds every workspace of an origin to the limits the person chose, one after another, and tells
 * the window what left each. A newer sweep wins: the one running stops at its next workspace. One
 * workspace that cannot be pruned is a warning and the rest still are.
 */
export function createHistorySweep(
    context: AppHandlerContext,
    retention: HistoryRetention,
): HistorySweep {
    let asked = 0;
    let running = Promise.resolve();

    async function prune(root: string, workspaceId: string): Promise<void> {
        const removed = await pruneHistory(root, workspaceId, new Date(), retention.limits());

        if (removed.length > 0) {
            pushToWindow(context.window, CHANNELS.historyPruned, { workspaceId, removed });
        }
    }

    async function pass({ root, stale }: Pass): Promise<void> {
        for (const workspaceId of await historyWorkspaceIds(root)) {
            if (stale()) {
                return;
            }

            await prune(root, workspaceId).catch((error: unknown) => {
                warn(context, error);
            });
        }
    }

    return () => {
        const repo = activeRepo();

        if (!repo.ok) {
            return running;
        }

        asked += 1;

        const turn = asked;
        const { root } = repo.value;

        running = running
            .then(() => pass({ root, stale: () => turn !== asked }))
            .catch((error: unknown) => {
                warn(context, error);
            });

        return running;
    };
}
