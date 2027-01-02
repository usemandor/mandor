import type { ActivityEntry, ConnectionMessageEntry } from '../activity-entry.js';

/** The number of the send an entry says never left, when that is all the entry is there to say. */
function unsentNumber(entry: ActivityEntry): number | undefined {
    return entry.kind === 'connection-message' && entry.detail.unsent === true
        ? entry.detail.sendId
        : undefined;
}

/** Whether an entry is a send said never to have left. Its number is spent on it. */
function neverLeft(entry: ActivityEntry, told: Set<number>): entry is ConnectionMessageEntry {
    return entry.kind === 'connection-message' && told.delete(entry.detail.sendId ?? 0);
}

/** The entry of a send as one that never left: its number is spent, and its payload stays. */
function unsent(entry: ConnectionMessageEntry): ConnectionMessageEntry {
    return { ...entry, detail: { ...entry.detail, sendId: undefined, unsent: true } };
}

/**
 * The timeline with what never left said on the line of each send, in the place of the word main
 * sent apart about it. A number starts again with every connection opened, so it names the
 * newest send that has it. A list with none of those words comes back as it was.
 */
export function unsentMarked(entries: ActivityEntry[]): ActivityEntry[] {
    if (!entries.some((entry) => unsentNumber(entry) !== undefined)) {
        return entries;
    }

    const told = new Set<number>();
    const kept = entries.toReversed().flatMap((entry) => {
        const number = unsentNumber(entry);

        if (number !== undefined) {
            told.add(number);

            return [];
        }

        return [neverLeft(entry, told) ? unsent(entry) : entry];
    });

    return kept.reverse();
}
