import { requestsStore } from '../requests-store.js';
import type { SendEntry } from '../responses.slice.js';

function sendIdOf(entry: SendEntry): string[] {
    const sendId = 'sendId' in entry ? entry.sendId : undefined;

    return sendId === undefined ? [] : [sendId];
}

/**
 * For what is kept of each send: says which ones some resource still shows, every time that may
 * have changed. Gives back the way to stop both this and the hearing it was given.
 */
export function followShownSends(
    stopHearing: () => void,
    keep: (sendIds: ReadonlySet<string>) => void,
): () => void {
    const stopWatching = requestsStore.subscribe((state) => {
        keep(new Set(Object.values(state.sends).flatMap(sendIdOf)));
    });

    return () => {
        stopHearing();
        stopWatching();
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
