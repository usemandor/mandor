import type {
    ActivityEntry,
    ConnectionMessage,
    ConnectionMessageEntry,
    PublishConfirmation,
} from '../activity-entry.js';

/** What the answer to a publish says, and why when the broker added something. */
type Answer = { confirmation: PublishConfirmation; reason: string | undefined };

/** Whether a broker is to answer for a publish: MQTT past QoS 0, STOMP one that asked. */
function answerable({ qos, receipt }: ConnectionMessage): boolean {
    return (qos ?? 0) > 0 || receipt === true;
}

/** The publishes on the timeline a broker is to answer for, by the name of their wait. */
function awaitedPublishes(entries: readonly ActivityEntry[]): ReadonlySet<string> {
    return new Set(
        entries.flatMap((entry) =>
            entry.kind === 'connection-message' && answerable(entry.detail)
                ? (entry.detail.id ?? [])
                : [],
        ),
    );
}

function answerOf(record: ConnectionMessage): Answer {
    if (record.lost === true || record.timedOut === true) {
        return { confirmation: 'unknown', reason: undefined };
    }

    return {
        confirmation: record.refused === true ? 'refused' : 'confirmed',
        reason: record.reason,
    };
}

function answered(entry: ConnectionMessageEntry, { confirmation, reason }: Answer): ActivityEntry {
    const detail = { ...entry.detail, confirmation, ...(reason === undefined ? {} : { reason }) };

    return { ...entry, detail };
}

/**
 * The timeline with what the broker answered said on the line of each publish, in the place of
 * the frame that closed its wait: a PUBACK is no message of anybody's. A list with no such
 * answer comes back as it was.
 */
export function publishesConfirmed(entries: ActivityEntry[]): ActivityEntry[] {
    const awaited = awaitedPublishes(entries);
    const answers = new Map<string, Answer>();

    if (awaited.size === 0) {
        return entries;
    }

    const kept = entries.filter((entry) => {
        if (entry.kind !== 'connection-message' || !awaited.has(entry.detail.replyTo ?? '')) {
            return true;
        }

        answers.set(entry.detail.replyTo ?? '', answerOf(entry.detail));

        return false;
    });

    if (answers.size === 0) {
        return entries;
    }

    return kept.map((entry) => {
        if (entry.kind !== 'connection-message') {
            return entry;
        }

        const answer = answers.get(entry.detail.id ?? '');

        return answer === undefined ? entry : answered(entry, answer);
    });
}
