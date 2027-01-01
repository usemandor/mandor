import type { WsClientState } from '../client/ws-client-state.js';
import { WsClientError } from '../client/ws-client-error.js';
import { socketFailureReasonOf } from '../client/socket-failure-reason.js';
import { checkConnection } from './check-connection.js';
import { clientStatePush } from './client-state-push.js';
import { ConnectionManagerError } from './connection-manager-error.js';
import { sizingOf, type ConnectionManagerOptions } from './connection-manager-options.js';
import type { ConnectionManagerEvents, SocketClosure } from './connection-manager-events.js';
import { refusePendingOpen, settlePendingOpen } from './open-closure.js';
import type {
    AcknowledgeRequest,
    CloseConnectionRequest,
    OpenConnectionRequest,
    RememberRequest,
    RetryNowConnectionRequest,
    SendConnectionRequest,
    StartOperationRequest,
    StopOperationRequest,
    SubscribeRequest,
    TransactionRequest,
    UnsubscribeRequest,
} from './connection-requests.js';
import {
    buildLiveConnection,
    openLiveConnection,
    type LiveConnection,
    type LiveConnectionHandlers,
    type LiveConnectionSizing,
} from './live-connection.js';
import { recordIncoming, recordNotice, recordSent } from './frame-records.js';
import { loseAcks } from './ack-waiting.js';
import { afterAttempt, dialAgain, type AttemptPorts } from './after-attempt.js';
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
} from './reconnect-policy.js';
import { sendEmission } from './send-emission.js';
import { oweSubscriptions, rememberIn } from './subscription-book.js';
import { stompOf } from './stomp-of.js';
import { resubscribe, subscribe, unsubscribe } from './subscriptions.js';
import type { Subscribed } from '../client/subscriptions-channel.js';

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
    private readonly attempts: AttemptPorts;

    constructor(
        private readonly events: ConnectionManagerEvents,
        options: ConnectionManagerOptions = {},
    ) {
        this.sizing = sizingOf(options);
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
        this.attempts = {
            connections: this.connections,
            closing: this.closing,
            handlers: this.handlers,
            onState: (push) => {
                this.events.onState(push);
            },
        };
    }

    async open(request: OpenConnectionRequest): Promise<void> {
        const connection = buildLiveConnection(request, this.handlers, this.sizing, this.reconnect);
        const opened = new Promise<void>((resolve, reject) => {
            connection.pendingOpen = { resolve, reject };
        });
        const waiting = takeOverId(this.connections, this.closing, connection);

        oweSubscriptions(connection.subscriptions, request.subscriptions);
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

    /**
     * What a subscription switched while its line is away is to be on the next one: owed to it,
     * or forgotten. Nothing is asked for now.
     */
    rememberSubscription({ connectionId, destination, subscription }: RememberRequest): void {
        rememberIn(this.held(connectionId, 'subscribe').subscriptions, destination, subscription);
    }

    /** Answers a message with ACK or NACK, and settles with whether the server confirmed it. */
    async acknowledge({ connectionId, ...request }: AcknowledgeRequest) {
        return stompOf(this.held(connectionId, 'acknowledge')).acknowledge(request);
    }

    async transaction({ connectionId, ...request }: TransactionRequest) {
        return stompOf(this.held(connectionId, 'run a transaction')).transaction(request);
    }

    close(request: CloseConnectionRequest): Promise<void> {
        const connection = this.connections.get(request.connectionId);

        if (connection === undefined) {
            return Promise.resolve();
        }

        // What still waited for an answer will get none: the timeline says so, as for a drop.
        loseAcks(connection);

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
            dialAgain(this.attempts, connection);
        });

        return Promise.resolve();
    }

    /**
     * For when the computer wakes or the network comes back, before any pong could say so: asks
     * each open connection whether it is still there, and dials the ones waiting their turn.
     */
    checkLines(): void {
        for (const connection of this.connections.values()) {
            checkConnection(connection, (due) => {
                dialAgain(this.attempts, due);
            });
        }
    }

    disposeAll(): void {
        for (const connection of [...this.connections.values(), ...this.closing.values()]) {
            retireConnection(connection);
        }

        this.connections.clear();
        this.closing.clear();
    }

    private handleState(connection: LiveConnection, state: WsClientState): void {
        this.events.onState(clientStatePush(connection, state));

        if (state === 'open') {
            const reopened = beginOpen(connection, performance.now());

            settlePendingOpen(connection);

            if (reopened) {
                resendOperations(connection);
            }

            resubscribe(connection, reopened);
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

    private handleClosed(connection: LiveConnection, closure: SocketClosure): void {
        const dropped = endOpen(connection, performance.now());

        loseUnanswered(connection);
        refusePendingOpen(connection, socketFailureReasonOf(connection.lastError), closure);
        connection.batcher.flush();
        afterAttempt(this.attempts, connection, { dropped, closure });
    }
}
