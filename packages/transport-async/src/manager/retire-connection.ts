import { keptAnswerOf } from '../client/server-answer.js';
import { cancelAcks, loseAcks } from './ack-waiting.js';
import { forgetCalls } from './call-book.js';
import { cancelCalls, cutDroppedCalls } from './call-operations.js';
import type { LiveConnection } from './live-connection.js';
import { cancelPendingOpen } from './open-closure.js';
import { forgetOperations, rejectAnswers } from './operation-book.js';
import { giveUpOperations, loseOperations } from './operations.js';
import { cancelRetry, isWaitingToDial } from './reconnect-policy.js';
import { forgetSubscriptions } from './subscription-book.js';
import { loseSubscriptions } from './subscription-notes.js';

/** What a dropped line leaves unanswered is said at once: nobody knows what the server did. */
export function loseUnanswered(connection: LiveConnection): void {
    const said = keptAnswerOf(connection.lastError);

    rejectAnswers(connection.operations);
    loseOperations(connection);
    cutDroppedCalls(connection);
    loseAcks(connection, said);
    loseSubscriptions(connection, said);
}

/**
 * What a connection being let go says before it goes quiet: what still waited for an answer will
 * get none, as for a drop, and every call still alive ends here.
 */
export function sayFarewell(connection: LiveConnection): void {
    loseAcks(connection);
    cancelCalls(connection);
}

/**
 * Stops what a connection would still do by itself — its retry, its ack waits, its operations —
 * and answers whether it was waiting to dial again. Its socket and its last batch are left to
 * the caller.
 */
export function silenceConnection(connection: LiveConnection): boolean {
    const waited = isWaitingToDial(connection);

    connection.userClosed = true;
    cancelRetry(connection);
    cancelAcks(connection);
    forgetOperations(connection.operations);
    forgetCalls(connection.calls);
    forgetSubscriptions(connection.subscriptions);

    return waited;
}

/**
 * Silences a connection for good: no retry, no wait, no operation, no frame and no state of it
 * reaches anyone again, and what its batcher still held is dropped. A caller that wants that
 * last batch heard flushes it first.
 */
export function retireConnection(connection: LiveConnection): void {
    silenceConnection(connection);
    connection.batcher.dispose();
    connection.client.dispose();
}

/** Lets a connection go with nobody left to hand its open to: whoever waits on it hears of it. */
export function disposeConnection(connection: LiveConnection): void {
    retireConnection(connection);
    cancelPendingOpen(connection);
}

/**
 * A connection that ended for good leaves the map, as a close by the user does: it held the
 * headers and the keys it opened with, and nothing closes an id whose view reads it as ended
 * — not leaving the origin either — so kept, they outlived the origin they were resolved from.
 * One with a call that outlived a GOAWAY stays until that call ends: it is still to be heard.
 */
export function releaseConnection(
    held: Map<string, LiveConnection>,
    closing: Map<string, LiveConnection>,
    connection: LiveConnection,
): void {
    const { connectionId } = connection.request;

    connection.batcher.flush();

    if (connection.calls.size > 0) {
        connection.whenCallsEnd = () => {
            releaseConnection(held, closing, connection);
        };

        return;
    }

    retireConnection(connection);

    if (held.get(connectionId) === connection) {
        held.delete(connectionId);
    }

    if (closing.get(connectionId) === connection) {
        closing.delete(connectionId);
    }
}

/**
 * Puts a connection under its id and silences whatever answered to it before. An id already held
 * is the renderer dialling again after it lost track of the socket it had — a window that
 * reloads forgets every state — and refusing would keep that id taken for as long as main lives.
 * An id whose socket the person closed and that is still finishing its close handshake gives it
 * up too: its frames, its waits and its `closed` would read as the new socket's, under one id.
 * The old socket goes quietly, its last batch heard first. Whoever still waits on its open is
 * handed back, to settle along with the socket that replaced it.
 */
export function takeOverId(
    held: Map<string, LiveConnection>,
    closing: Map<string, LiveConnection>,
    connection: LiveConnection,
): LiveConnection['pendingOpen'] {
    const { connectionId } = connection.request;
    const previous = held.get(connectionId) ?? closing.get(connectionId);

    held.set(connectionId, connection);
    closing.delete(connectionId);

    if (previous === undefined) {
        return undefined;
    }

    sayFarewell(previous);
    giveUpOperations(previous);
    previous.batcher.flush();
    retireConnection(previous);

    return previous.pendingOpen;
}
