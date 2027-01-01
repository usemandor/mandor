import type { AsyncClientSend } from '../client/async-client.js';
import { emitsNothing } from '../client/socketio-payload.js';
import { ackWaitOf } from './ack-wait-of.js';
import type { SendConnectionRequest } from './connection-requests.js';
import {
    recordOf,
    withArgs,
    withBroker,
    type ActivityRecord,
} from '../activity/activity-record.js';

import type { LiveConnection } from './live-connection.js';
import { travelledDelivery } from './travelled-delivery.js';

/** How many waits that ran out are remembered, so a late answer still finds its emission. */
export const EXPIRED_ACKS_KEPT = 64;

/**
 * What the waits read of a connection: the name it goes by, the sequence, the book of open
 * waits and the book of those that ran out, and the timeline a wait that runs out writes to.
 */
export type AckBook = Pick<LiveConnection, 'acks' | 'ackSeq' | 'expiredAcks'> & {
    batcher: Pick<LiveConnection['batcher'], 'record'>;
    request: Pick<
        LiveConnection['request'],
        'connectionId' | 'transport' | 'ackTimeoutMs' | 'mqtt'
    >;
};

/** The whole milliseconds gone by since a reading of `performance.now()`. */
function since(at: number): number {
    return Math.round(performance.now() - at);
}

/**
 * Names one emission that asks for an answer: the record the timeline gets, and what the client
 * sends. Its wait is armed by `armAck` once the emission left, so one refused before leaving
 * leaves no wait behind.
 */
export function emissionOf(
    connection: AckBook,
    request: SendConnectionRequest,
): { record: ActivityRecord; send: AsyncClientSend } {
    // The record stays the text that was written; only the client learns what it spells.
    const mark = request.json === true ? { json: true } : {};
    // An event that left with no argument reads as one that arrived with none.
    const bare = connection.request.transport === 'socketio' && emitsNothing(request.data, mark);
    const out: ActivityRecord = {
        ...withBroker(
            withArgs(
                recordOf('out', request.data, request.origin, request.event),
                bare ? 0 : undefined,
            ),
            travelledDelivery(connection.request, request.delivery),
        ),
        ...(request.schemaUnmet === true ? { schemaUnmet: true } : {}),
        ...(request.schemaUnchecked === true ? { schemaUnchecked: true } : {}),
    };

    const wait = ackWaitOf(request, connection.request);
    const named = {
        event: request.event,
        ...mark,
        ...(request.delivery === undefined ? {} : { delivery: request.delivery }),
    };

    if (wait === undefined) {
        return { record: out, send: named };
    }

    const id = `ack-${connection.request.connectionId}-${String((connection.ackSeq += 1))}`;

    return {
        record: { ...out, id },
        send: { ...named, ack: { id, timeoutMs: wait.timeoutMs } },
    };
}

/**
 * Opens the wait of an emission that left asking for an answer: it closes by itself when the
 * time runs out, and the timeline sees that close as one more frame, linked to the emission it
 * belonged to, so no entry stays hanging for ever.
 */
export function armAck(connection: AckBook, send: AsyncClientSend): void {
    if (send.ack === undefined) {
        return;
    }

    const { id, timeoutMs } = send.ack;
    // The clock that only goes forward: the one of the machine may be set back meanwhile.
    const at = performance.now();
    const timer = setTimeout(() => {
        connection.acks.delete(id);
        rememberExpired(connection, id, at);
        connection.batcher.record({
            ...recordOf('in', '', undefined, send.event),
            elapsedMs: since(at),
            replyTo: id,
            timedOut: true,
        });
    }, timeoutMs);

    connection.acks.set(id, { at, event: send.event, timer });
}

/**
 * Keeps the name of a wait that ran out, with when its emission left. Only the last few stay:
 * the oldest goes first, so a connection that never gets answers does not grow for ever.
 */
function rememberExpired(connection: Pick<AckBook, 'expiredAcks'>, id: string, at: number): void {
    connection.expiredAcks.set(id, at);

    for (const oldest of connection.expiredAcks.keys()) {
        if (connection.expiredAcks.size <= EXPIRED_ACKS_KEPT) {
            return;
        }

        connection.expiredAcks.delete(oldest);
    }
}

/**
 * The record of an answer: linked to the emission it closes, with the time it took. One that
 * comes after its wait ran out still names its emission, and says it came late.
 */
export function recordReply(
    connection: Pick<AckBook, 'acks' | 'expiredAcks'>,
    message: {
        data: string | Uint8Array;
        event?: string | undefined;
        replyTo?: string | undefined;
    },
): ActivityRecord {
    return {
        ...recordOf('in', message.data, undefined, message.event),
        replyTo: message.replyTo,
        ...timingOf(connection, message.replyTo ?? ''),
    };
}

/** What the time of an answer says: how long it took, and whether the wait had run out. */
function timingOf(
    connection: Pick<AckBook, 'acks' | 'expiredAcks'>,
    replyTo: string,
): Pick<ActivityRecord, 'elapsedMs' | 'lateReply'> {
    const elapsedMs = settleAck(connection, replyTo);

    if (elapsedMs !== undefined) {
        return { elapsedMs };
    }

    const expiredAt = connection.expiredAcks.get(replyTo);

    if (expiredAt === undefined) {
        return {};
    }

    connection.expiredAcks.delete(replyTo);

    return { elapsedMs: since(expiredAt), lateReply: true };
}

/** Closes the wait an answer came for, and answers how long it took. */
export function settleAck(connection: Pick<AckBook, 'acks'>, replyTo: string): number | undefined {
    const waiting = connection.acks.get(replyTo);

    if (waiting === undefined) {
        return undefined;
    }

    clearTimeout(waiting.timer);
    connection.acks.delete(replyTo);

    return since(waiting.at);
}

/**
 * Closes the waits of a socket that dropped, each as one more frame of the timeline: the answer
 * was to come by that line, and nobody knows whether the server did what it was asked.
 */
export function loseAcks(connection: Pick<AckBook, 'acks' | 'batcher'>, said?: string): void {
    for (const [id, { at, event, timer }] of connection.acks) {
        clearTimeout(timer);
        connection.batcher.record({
            ...recordOf('in', '', undefined, event),
            elapsedMs: since(at),
            lost: true,
            ...(said === undefined ? {} : { reason: said }),
            replyTo: id,
        });
    }

    connection.acks.clear();
}

/** Forgets every wait of a connection that is going away or being replaced, and the late ones too. */
export function cancelAcks(connection: Pick<AckBook, 'acks' | 'expiredAcks'>): void {
    for (const waiting of connection.acks.values()) {
        clearTimeout(waiting.timer);
    }

    connection.acks.clear();
    connection.expiredAcks.clear();
}
