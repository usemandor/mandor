import type { ActivityEntry, ConnectionMessageEntry } from '../activity-entry.js';

function waits(entry: ActivityEntry): entry is ConnectionMessageEntry {
    return entry.kind === 'connection-message' && entry.detail.ackDue !== undefined;
}

function unasked(entry: ConnectionMessageEntry): ActivityEntry {
    return { ...entry, detail: { ...entry.detail, ackDue: undefined } };
}

/**
 * The timeline with no answer left to give on what came before its last line of status: a
 * broker takes an answer only on the line that brought the message. A list with nothing of the
 * kind comes back as it was.
 */
export function staleAcksDropped(entries: ActivityEntry[]): ActivityEntry[] {
    const line = Math.max(
        entries.findLastIndex((entry) => entry.kind === 'connection-status'),
        0,
    );

    if (!entries.slice(0, line).some(waits)) {
        return entries;
    }

    return entries.map((entry, index) => (index < line && waits(entry) ? unasked(entry) : entry));
}
