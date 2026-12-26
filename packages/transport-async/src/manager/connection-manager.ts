import { armAck, emissionOf } from './ack-waiting.js';
import type { WsClientState } from '../client/ws-client-state.js';
import { WsClientError } from '../client/ws-client-error.js';
import { socketFailureReasonOf } from '../client/socket-failure-reason.js';
import { ConnectionManagerError } from './connection-manager-error.js';
import type { ConnectionManagerEvents, SocketClosure } from './connection-manager-events.js';
import { isFatalClosure } from './fatal-closure.js';
import { refusePendingOpen, settlePendingOpen } from './open-closure.js';
import type {
    CloseConnectionRequest,
    OpenConnectionRequest,
    RetryNowConnectionRequest,
    SendConnectionRequest,
    StartOperationRequest,
    StopOperationRequest,
} from './connection-requests.js';
import {
    buildLiveConnection,
    openLiveConnection,
    redial,
    type LiveConnection,
    type LiveConnectionHandlers,
    type LiveConnectionSizing,
} from './live-connection.js';
import { recordIncoming, recordSent } from './frame-records.js';
import { rejectAnswers } from './operation-book.js';
import { loseOperations, resendOperations, startOperation, stopOperation } from './operations.js';
import { retireConnection, silenceConnection, takeOverId } from './retire-connection.js';
import {
    beginOpen,
    DEFAULT_RECONNECT_POLICY,
    endOpen,
    NO_RETRIES,
    type ReconnectPolicy,
    retryConnectionNow,
    retryStatePush,
    scheduleRetry,
} from './reconnect-policy.js';

/** The reasons Mandor itself cuts a live socket for: a drop that names one says so. */
const LOCAL_CAUSES: ReadonlySet<string> = new Set(['keepalive', 'too-large']);

export type ConnectionManagerOptions = {
    /** Hard ceiling of buffered records per connection. The oldest are dropped past it. */
    bufferMax?: number;
    /** Records that trigger an immediate flush. */
    batchSize?: number;
    /** How long a partial batch waits before flushing. */
    batchWindowMs?: number;
    reconnect?: ReconnectPolicy;
};

/**
 * Many sockets alive at once, without one IPC per frame. One client per connection id,
 * activity batched per connection, and reconnection with backoff only when the close was
 * not the user's. Closing a connection removes its map entry: the map is what grows with
 * use. The surface matches the `SocketManager` port that `@mandor/host` declares.
 */
export class ConnectionManager {
    private readonly connections = new Map<string, LiveConnection>();
    /** Sockets the person closed that are still finishing their close handshake, by id. */
    private readonly closing = new Map<string, LiveConnection>();
    private readonly sizing: LiveConnectionSizing;
    private readonly reconnect: ReconnectPolicy;
    private readonly handlers: LiveConnectionHandlers;

    constructor(
        private readonly events: ConnectionManagerEvents,
        options: ConnectionManagerOptions = {},
    ) {
        this.sizing = {
            batchSize: options.batchSize ?? 100,
            batchWindowMs: options.batchWindowMs ?? 50,
            bufferMax: options.bufferMax ?? 1_000,
        };
        this.reconnect = options.reconnect ?? DEFAULT_RECONNECT_POLICY;
        this.handlers = {
            onState: this.handleState.bind(this),
            onMessage: recordIncoming,
            onSent: recordSent,
            onClosed: this.handleClosed.bind(this),
            onActivity: (connectionId, records) => {
                this.events.onActivity({ connectionId, records });
            },
        };
    }

    async open(request: OpenConnectionRequest): Promise<void> {
        const connection = buildLiveConnection(request, this.handlers, this.sizing, this.reconnect);
        const opened = new Promise<void>((resolve, reject) => {
            connection.pendingOpen = { resolve, reject };
        });
        const waiting = takeOverId(this.connections, this.closing, connection);

        openLiveConnection(this.connections, connection, waiting);

        if (waiting !== undefined) {
            opened.then(waiting.resolve, waiting.reject);
        }

        await opened;
    }

    /**
     * Sends one emission. A throw while writing it is the rejection: an emission that never left
     * waits for no answer.
     */
    send(request: SendConnectionRequest): Promise<void> {
        return new Promise((resolve) => {
            const connection = this.connections.get(request.connectionId);

            if (connection === undefined) {
                throw new ConnectionManagerError('send', request.connectionId);
            }

            if (connection.client.state !== 'open') {
                throw new WsClientError('send', connection.client.state);
            }

            // An emission that waits for an answer carries its own name: the reply links back to
            // it, and a wait past its time closes as one more frame of the timeline.
            const { record, send } = emissionOf(connection, request);

            connection.client.send(request.data, send);
            armAck(connection, send);
            connection.batcher.record(record);
            resolve();
        });
    }

    /**
     * Opens an operation on a GraphQL connection. The promise of a silent one settles with what
     * the server answers; any other settles once the operation left, and its answers reach the
     * timeline. A throw while writing it is the rejection.
     */
    startOperation(request: StartOperationRequest): Promise<unknown> {
        return new Promise((resolve) => {
            const connection = this.held(request.connectionId, 'start an operation');

            resolve(startOperation(connection, request));
        });
    }

    stopOperation(request: StopOperationRequest): Promise<void> {
        return new Promise((resolve) => {
            stopOperation(this.held(request.connectionId, 'stop an operation'), request);
            resolve();
        });
    }

    close(request: CloseConnectionRequest): Promise<void> {
        const connection = this.connections.get(request.connectionId);

        if (connection === undefined) {
            return Promise.resolve();
        }

        const waiting = silenceConnection(connection);

        connection.batcher.flush();
        this.connections.delete(request.connectionId);
        this.closing.set(request.connectionId, connection);
        connection.client.close();

        // A connection waiting for its next attempt has no socket to close: its client ended when
        // the last one dropped, so nothing would report the end the window waits for. It is told
        // the way any close the person asked for is, through closing, where its operations end.
        if (waiting) {
            this.events.onState({ connectionId: request.connectionId, state: 'closing' });
            this.events.onState({ connectionId: request.connectionId, state: 'closed' });
            this.release(connection);
        }

        return Promise.resolve();
    }

    retryNow(request: RetryNowConnectionRequest): Promise<void> {
        retryConnectionNow(this.connections.get(request.connectionId), (connection) => {
            this.retry(connection);
        });

        return Promise.resolve();
    }

    disposeAll(): void {
        for (const connection of [...this.connections.values(), ...this.closing.values()]) {
            retireConnection(connection);
        }

        this.connections.clear();
        this.closing.clear();
    }

    private handleState(connection: LiveConnection, state: WsClientState): void {
        this.events.onState({ connectionId: connection.request.connectionId, state });

        if (state === 'open') {
            const reopened = beginOpen(connection, performance.now());

            settlePendingOpen(connection);

            if (reopened) {
                resendOperations(connection);
            }
        }
    }

    /** The connection a request names; one the manager does not hold is the caller's mistake. */
    private held(connectionId: string, operation: 'start an operation' | 'stop an operation') {
        const connection = this.connections.get(connectionId);

        if (connection === undefined) {
            throw new ConnectionManagerError(operation, connectionId);
        }

        return connection;
    }

    /**
     * A retry push says why the attempt before it ended, unless that attempt was a live socket
     * dropping. Attempts go back to zero only after a socket that stayed open a while, so a
     * server that keeps hanging up at once runs out of them.
     */
    private handleClosed(connection: LiveConnection, closure: SocketClosure): void {
        const dropped = endOpen(connection, performance.now());
        const reason = socketFailureReasonOf(connection.lastError);

        rejectAnswers(connection.operations);
        loseOperations(connection);

        refusePendingOpen(connection, reason, closure);

        connection.batcher.flush();

        const fatal = isFatalClosure(connection.request.transport, closure);
        const outcome = scheduleRetry(connection, fatal ? NO_RETRIES : connection.policy, () => {
            this.retry(connection);
        });
        // A fatal close also ends the tries, but the window must not open it again by itself. With
        // no tries of its own (a script ran first, or retries are off) nothing was exhausted.
        const gaveUp =
            outcome === 'exhausted' && !fatal && connection.policy.maxAttempts > 0
                ? { exhausted: true }
                : {};
        const push = retryStatePush(connection.request.connectionId, connection, outcome);

        if (push !== undefined) {
            this.events.onState({
                ...push,
                closure,
                ...(dropped && !LOCAL_CAUSES.has(reason) ? {} : { reason }),
                ...gaveUp,
            });
        }

        if (outcome !== 'scheduled') {
            this.release(connection);
        }
    }

    /**
     * A connection that ended for good leaves the map, as a close by the user does: it held the
     * headers and the keys it opened with, and nothing closes an id whose view reads it as ended
     * — not leaving the origin either — so kept, they outlived the origin they were resolved from.
     */
    private release(connection: LiveConnection): void {
        const { connectionId } = connection.request;

        retireConnection(connection);

        if (this.connections.get(connectionId) === connection) {
            this.connections.delete(connectionId);
        }

        if (this.closing.get(connectionId) === connection) {
            this.closing.delete(connectionId);
        }
    }

    private retry(connection: LiveConnection): void {
        redial(connection, this.handlers);
    }
}
