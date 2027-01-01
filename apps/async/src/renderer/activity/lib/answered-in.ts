import type { AckAnswer, ActivityEntry, ConnectionMessageEntry } from '../activity-entry.js';

function waits(entry: ActivityEntry): entry is ConnectionMessageEntry {
    return (
        entry.kind === 'connection-message' &&
        entry.detail.ackDue !== undefined &&
        entry.detail.answered === undefined
    );
}

function subscriptionOf({ detail }: ConnectionMessageEntry): number | undefined {
    return detail.properties?.subscriptionIds?.[0];
}

/** `client` answers for everything its subscription brought before it, too. */
function covered(target: ConnectionMessageEntry, entry: ConnectionMessageEntry): boolean {
    return (
        target.detail.ackDue?.mode === 'client' && subscriptionOf(entry) === subscriptionOf(target)
    );
}

/**
 * The buffer with what was done said on the message answered, and on the ones its answer covers.
 * The same list comes back when the buffer holds no such message.
 */
export function answeredIn(
    entries: ActivityEntry[],
    entryId: string,
    answered: AckAnswer,
    answerConfirmed: boolean,
): ActivityEntry[] {
    const at = entries.findIndex((entry) => entry.id === entryId);
    const target = entries[at];

    if (target === undefined || !waits(target)) {
        return entries;
    }

    return entries.map((entry, index) => {
        if (index > at || !waits(entry) || (entry !== target && !covered(target, entry))) {
            return entry;
        }

        return { ...entry, detail: { ...entry.detail, answered, answerConfirmed } };
    });
}
