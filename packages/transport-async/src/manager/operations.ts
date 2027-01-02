import { recordOf, withGraphql } from '../activity/activity-record.js';
import type { OperationsChannel } from '../client/async-client.js';
import { WsClientError } from '../client/ws-client-error.js';
import type { GraphqlEvent } from '../graphql/graphql-protocol.js';
import type { StartOperationRequest, StopOperationRequest } from './connection-requests.js';
import type { LiveConnection } from './live-connection.js';
import { leaveBook, type Answer, type LiveOperation } from './operation-book.js';
import { OperationError } from './operation-error.js';

/**
 * How long a silent operation waits for the server's answer before it gives up and tells the
 * server so: what a request waits by default.
 */
const SILENT_ANSWER_MS = 30_000;

/** The way a connection carries operations. Only a GraphQL one has it. */
function channelOf(connection: LiveConnection): OperationsChannel {
    const channel = connection.client.operations;

    if (channel === undefined) {
        throw new OperationError('connection-not-graphql');
    }

    return channel;
}

function recordFrame(
    connection: LiveConnection,
    text: string,
    event: GraphqlEvent,
    origin: string | undefined,
): void {
    connection.batcher.record(withGraphql(recordOf('out', text, origin, undefined), event));
}

/** Writes the start of an operation; one that answers its caller leaves no trace on the timeline. */
function writeStart(connection: LiveConnection, id: string, operation: LiveOperation): void {
    const text = channelOf(connection).start(id, operation.payload);

    if (operation.answer === undefined) {
        recordFrame(connection, text, { kind: 'start', operationId: id }, operation.origin);
    }
}

/**
 * Opens an operation on the connection. It throws what keeps it from being written, so the
 * caller turns it into a rejection. A silent operation settles with the server's answer, or
 * with `timeout` once its deadline passes; any other settles at once, and what comes back
 * reaches the timeline.
 */
export function startOperation(
    connection: LiveConnection,
    request: StartOperationRequest,
): Promise<unknown> {
    const { operationId, payload, origin } = request;

    channelOf(connection);

    if (connection.client.state !== 'open') {
        throw new WsClientError('send', connection.client.state);
    }

    const resume = request.resume ?? false;

    // An operation is held only once its start left: one the socket refused was never started,
    // and nothing is lost or asked again for it.
    if (request.silent !== true) {
        const operation = { payload, origin, answer: undefined, resume };

        writeStart(connection, operationId, operation);
        connection.operations.set(operationId, operation);

        return Promise.resolve(undefined);
    }

    return new Promise((resolve, reject) => {
        const answer = {
            resolve: (value: unknown) => {
                resolve(value);
            },
            reject: (error: OperationError) => {
                reject(error);
            },
            answered: false,
        };
        const operation: LiveOperation = { payload, origin, answer, resume };

        writeStart(connection, operationId, operation);
        connection.operations.set(operationId, operation);
        // The deadline starts once the start left: a start the socket refused waits for nothing.
        // It is the last word on the operation, answered or not: an answer that no `complete`
        // follows leaves the book here, with a stop to the server.
        operation.timer = setTimeout(() => {
            endOperation(connection, operationId, 'timeout');
        }, request.timeoutMs ?? SILENT_ANSWER_MS);
    });
}

/**
 * Ends an operation, and tells the server unless the socket is down: an operation the new socket
 * would have asked again for is forgotten, not asked.
 */
function endOperation(
    connection: LiveConnection,
    operationId: string,
    reason: 'stopped' | 'timeout',
): void {
    const operation = leaveBook(connection.operations, operationId);

    if (operation === undefined) {
        return;
    }

    operation.answer?.reject(new OperationError(reason));

    if (connection.client.state !== 'open') {
        return;
    }

    const text = channelOf(connection).stop(operationId);

    if (text !== undefined && operation.answer === undefined) {
        recordFrame(connection, text, { kind: 'stop', operationId }, operation.origin);
    }
}

/** Ends an operation the person stopped. */
export function stopOperation(connection: LiveConnection, request: StopOperationRequest): void {
    endOperation(connection, request.operationId, 'stopped');
}

function settle(answer: Answer, event: GraphqlEvent): void {
    if (answer.answered) {
        return;
    }

    answer.answered = true;

    if (event.kind === 'next') {
        answer.resolve(event.payload);

        return;
    }

    answer.reject(new OperationError('rejected', event.payload));
}

/**
 * What the server said about an operation that is alive: a finished one leaves the book, and a
 * silent one hands its answer to the caller. True when the frame was swallowed that way, so it
 * stays off the timeline.
 */
export function answerOperation(connection: LiveConnection, event: GraphqlEvent): boolean {
    const id = event.operationId ?? '';
    const operation = connection.operations.get(id);

    if (operation === undefined) {
        return false;
    }

    operation.heard = operation.heard === true || event.kind === 'next';

    if (event.kind === 'complete' || event.kind === 'error') {
        leaveBook(connection.operations, id);
    }

    if (operation.answer === undefined) {
        return false;
    }

    settle(operation.answer, event);

    return true;
}

/**
 * An operation given up, with a local frame on the timeline: `lost` when the server had said
 * nothing of it yet, and `interrupted` when it had answered and the end never came.
 */
function giveUp(connection: LiveConnection, id: string, operation: LiveOperation): void {
    const kind = operation.heard === true ? 'interrupted' : 'lost';

    leaveBook(connection.operations, id);
    recordFrame(connection, '', { kind, operationId: id }, operation.origin);
}

/**
 * What a socket that dropped leaves behind: the operations that do not resume are given up.
 * Nobody knows if the server ran them, and asking again would run them twice, so the window is
 * told so. The silent ones are not here: their caller already heard the loss.
 */
export function loseOperations(connection: LiveConnection): void {
    for (const [id, operation] of connection.operations) {
        if (operation.answer === undefined && !operation.resume) {
            giveUp(connection, id, operation);
        }
    }
}

/**
 * What a connection that will not ask again gives up: no socket follows for what was to resume.
 * The window keeps those listed as alive until each has its frame.
 */
export function giveUpOperations(connection: LiveConnection): void {
    for (const [id, operation] of connection.operations) {
        if (operation.answer === undefined) {
            giveUp(connection, id, operation);
        }
    }
}

/** A new socket asks again for what the lost one was carrying, under the names it had. */
export function resendOperations(connection: LiveConnection): void {
    for (const [id, operation] of connection.operations) {
        writeStart(connection, id, operation);
    }
}
