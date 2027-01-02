import { collectionStore, isItemGone } from '@mandor/collections';

import { requestsStore } from '../requests-store.js';
import type { SendEntry } from '../responses.slice.js';

function sendIdOf(entry: SendEntry): string[] {
    const sendId = 'sendId' in entry ? entry.sendId : undefined;

    return sendId === undefined ? [] : [sendId];
}

/**
 * For what is kept of each send: says which ones some resource still shows, every time that may
 * have changed. A request deleted here or by somebody else shows nothing any more, though its tab
 * stays open. Gives back the way to stop both this and the hearing it was given.
 */
export function followShownSends(
    stopHearing: () => void,
    keep: (sendIds: ReadonlySet<string>) => void,
): () => void {
    function tell(): void {
        const shown = Object.entries(requestsStore.getState().sends).filter(
            ([resource]) => !isItemGone(resource),
        );

        keep(new Set(shown.flatMap(([, entry]) => sendIdOf(entry))));
    }

    const stopWatching = requestsStore.subscribe(tell);
    const stopReading = collectionStore.subscribe((state, before) => {
        if (state.nodes !== before.nodes || state.treeOf !== before.treeOf) {
            tell();
        }
    });

    return () => {
        stopHearing();
        stopWatching();
        stopReading();
    };
}

/** What is kept of the sends still shown; the same record when none of it goes. */
export function shownRuns<Run>(
    runs: Record<string, Run>,
    sendIds: ReadonlySet<string>,
): Record<string, Run> {
    const kept = Object.entries(runs).filter(([sendId]) => sendIds.has(sendId));

    return kept.length === Object.keys(runs).length ? runs : Object.fromEntries(kept);
}
