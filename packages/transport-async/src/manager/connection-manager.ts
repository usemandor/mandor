import type { WsClientState } from '../client/ws-client-state.js';
import { WsClientError } from '../client/ws-client-error.js';
import { socketFailureReasonOf } from '../client/socket-failure-reason.js';
import { closedBecause } from './closed-because.js';
import { ConnectionManagerError } from './connection-manager-error.js';
import type { ConnectionManagerEvents, SocketClosure } from './connection-manager-events.js';
import { refusePendingOpen, settlePendingOpen } from './open-closure.js';
import type {
    CloseConnectionRequest,
    OpenConnectionRequest,
    RetryNowConnectionRequest,
    SendConnectionRequest,
    StartOperationRequest,
    StopOperationRequest,
    SubscribeRequest,
    UnsubscribeRequest,
} from './connection-requests.js';
import {
    buildLiveConnection,
    openLiveConnection,
    redial,
    type LiveConnection,
    type LiveConnectionHandlers,
    type LiveConnectionSizing,
} from './live-connection.js';
import { recordIncoming, recordNotice, recordSent } from './frame-records.js';
import { resendOperations, startOperation, stopOperation } from './operations.js';
import {
    loseUnanswered,
    releaseConnection,
    retireConnection,
    silenceConnection,
    takeOverId,
} from './retire-connection.js';
import {
    beginOpen,
    DEFAULT_RECONNECT_POLICY,
    endOpen,
    type ReconnectPolicy,
    retryConnectionNow,
    retryStatePush,
} from './reconnect-policy.js';
import { retryAfter } from './retry-after.js';
import { sendEmission } from './send-emission.js';
import { resubscribe, subscribe, unsubscribe } from './subscriptions.js';
import type { Subscribed } from '../client/subscriptions-channel.js';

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
            onNotice: recordNotice,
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

            sendEmission(connection, request);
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

    /**
     * Asks a broker to deliver a destination. The promise settles with the broker's own answer,
     * and a subscription it took is asked for again on every new line.
     */
    async subscribe({ connectionId, ...request }: SubscribeRequest): Promise<Subscribed> {
        return subscribe(this.held(connectionId, 'subscribe'), request);
    }

    async unsubscribe({ connectionId, ...request }: UnsubscribeRequest): Promise<void> {
        return unsubscribe(this.held(connectionId, 'unsubscribe'), request);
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
            releaseConnection(this.connections, this.closing, connection);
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
        const { connectionId } = connection.request;
        const { resumedAfter } = connection.client;
        const resumed = state === 'open' && resumedAfter !== undefined ? { resumedAfter } : {};

        this.events.onState({ connectionId, state, ...resumed });

        if (state === 'open') {
            const reopened = beginOpen(connection, performance.now());

            settlePendingOpen(connection);

            if (reopened) {
                resendOperations(connection);
                resubscribe(connection);
            }
        }
    }

    /** The connection a request names; one the manager does not hold is the caller's mistake. */
    private held(connectionId: string, operation: ConnectionManagerError['operation']) {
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

        loseUnanswered(connection);

        refusePendingOpen(connection, reason, closure);

        connection.batcher.flush();

        const { outcome, gaveUp, farewell } = retryAfter(connection, closure, () => {
            this.retry(connection);
        });
        const push = retryStatePush(connection.request.connectionId, connection, outcome);

        if (push !== undefined) {
            this.events.onState({
                ...push,
                closure,
                ...closedBecause(dropped, reason, connection.lastError),
                ...gaveUp,
            });
        }

        // No retry follows to say why: the server asked, on a return, to be left alone.
        if (farewell) {
            const { connectionId } = connection.request;

            this.events.onState({ connectionId, reason, state: 'closed' });
        }

        if (outcome !== 'scheduled') {
            releaseConnection(this.connections, this.closing, connection);
        }
    }

    private retry(connection: LiveConnection): void {
        redial(connection, this.handlers);
    }
}
