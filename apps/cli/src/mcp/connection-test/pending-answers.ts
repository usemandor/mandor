import type { ActivityRecord } from '@mandor/transport-async';

import type { CallEndings } from './call-endings.js';

/** What the server answers a GraphQL operation with. */
const ANSWERS: ReadonlySet<string> = new Set(['next', 'error', 'complete']);

/** What was sent and must be answered: emissions with an ack, operations and calls. */
export type PendingAnswers = {
    follow: (record: ActivityRecord) => void;
    /** What must be answered and carries no ack: kept as an ack is. */
    owes: (id: string) => void;
    awaiting: () => boolean;
    /** One of those got no answer, in time or at all. */
    unacked: () => boolean;
};

/** The GraphQL operation this record answers, when it answers one. */
function answeredBy({ graphql }: ActivityRecord): string | undefined {
    if (graphql === undefined || !ANSWERS.has(graphql.message)) {
        return undefined;
    }

    return graphql.operationId ?? '';
}

export function newPendingAnswers(calls: Pick<CallEndings, 'follow'>): PendingAnswers {
    const unanswered = new Set<string>();
    const heardOf = new Set<string>();
    let expired = false;

    return {
        follow(record) {
            const { direction, id, lost, replyTo, timedOut } = record;
            const done = calls.follow(record) ?? answeredBy(record);

            if (done !== undefined) {
                heardOf.add(done);
                unanswered.delete(done);
            }

            if (direction === 'out' && id !== undefined) {
                unanswered.add(id);
            }

            // A wait whose connection dropped stays open: no answer came, and none will.
            if (replyTo !== undefined && lost !== true) {
                unanswered.delete(replyTo);
                expired ||= timedOut === true;
            }
        },
        owes(id) {
            // The answer may have come before the send was told it left.
            if (!heardOf.has(id)) {
                unanswered.add(id);
            }
        },
        awaiting: () => unanswered.size > 0,
        unacked: () => expired || unanswered.size > 0,
    };
}
