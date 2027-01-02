import { ActivityBatcher } from '../activity/activity-batcher.js';
import type { ActivityRecord } from '../activity/activity-record.js';
import type { AsyncClient, AsyncClientEvents, SentFrame } from '../client/async-client.js';
import type { BrokerNotice } from '../client/message-delivery.js';
import type { WsClientState } from '../client/ws-client-state.js';
import type { WsMessage } from '../client/ws-message.js';
import { clientOf } from './client-of.js';
import type { SocketClosure } from './connection-manager-events.js';
import type { OpenConnectionRequest } from './connection-requests.js';
import { dialRefusalOf } from './dial-refusal.js';
import type { CallBook } from './call-book.js';
import type { OperationBook } from './operation-book.js';
import type { ReconnectPolicy } from './reconnect-policy.js';
import { emptySubscriptionBook, type SubscriptionBook } from './subscription-book.js';

/** One connection the manager holds: its socket, its batcher, and its retry bookkeeping. */
export type LiveConnection = {
    request: OpenConnectionRequest;
    client: AsyncClient;
    batcher: ActivityBatcher;
    /** The policy this connection came in with; the manager default filled it when absent. */
    policy: ReconnectPolicy;
    reconnectTimer: Timer | undefined;
    /** The request of the next attempt being renewed; the switch that drops that attempt. */
    renewing?: AbortController | undefined;
    pendingOpen: { resolve: () => void; reject: (error: unknown) => void } | undefined;
    userClosed: boolean;
    /** Whether the socket ever opened: a first attempt that never opened is not retried. */
    openedOnce: boolean;
    /** When the socket of this attempt opened; none while the attempt has not opened. */
    openedAt: number | undefined;
    attempts: number;
    /** The wait of the attempt now armed, kept only when a server asked for one. */
    waitMs?: number | undefined;
    /** The last error the socket raised: why its attempt ended. A new attempt starts without one. */
    lastError: unknown;
    /** The sequence that numbers what is sent. */
    sendSeq: number;
    /** The sequence that names emissions asking for an answer, and the waits still open. */
    ackSeq: number;
    /** The waits still open: when the emission left, its name, and the close of the wait. */
    acks: Map<string, { at: number; event: string | undefined; timer: Timer }>;
    /**
     * The waits that ran out, by name and with the time the emission left: the last few, so an
     * answer that comes late can still be linked to what it answers. Oldest first.
     */
    expiredAcks: Map<string, number>;
    /** The operations alive on a GraphQL socket, by the name the server knows them by. */
    operations: OperationBook;
    /** The calls alive on a gRPC connection. */
    calls: CallBook;
    /** Set on a connection that gave up while calls of an earlier line were still running. */
    whenCallsEnd?: (() => void) | undefined;
    /** What a broker was asked to deliver. */
    subscriptions: SubscriptionBook;
};

/** What the manager does with whatever happens on the socket. */
export type LiveConnectionHandlers = {
    onState: (connection: LiveConnection, state: WsClientState) => void;
    onMessage: (connection: LiveConnection, message: WsMessage) => void;
    onSent: (connection: LiveConnection, frame: SentFrame) => void;
    onNotice: (connection: LiveConnection, notice: BrokerNotice) => void;
    onClosed: (connection: LiveConnection, closure: SocketClosure) => void;
    onActivity: (connectionId: string, records: ActivityRecord[]) => void;
};

export type LiveConnectionSizing = {
    batchSize: number;
    batchWindowMs: number;
    bufferMax: number;
};

type Timer = ReturnType<typeof setTimeout>;

export function buildLiveConnection(
    request: OpenConnectionRequest,
    handlers: LiveConnectionHandlers,
    sizing: LiveConnectionSizing,
    defaultPolicy: ReconnectPolicy,
): LiveConnection {
    const connection: LiveConnection = {
        request,
        client: clientOf(
            request,
            eventsOf(() => connection, handlers),
        ),
        batcher: new ActivityBatcher(
            (records) => {
                handlers.onActivity(request.connectionId, records);
            },
            sizing.batchSize,
            sizing.batchWindowMs,
            sizing.bufferMax,
        ),
        policy: request.reconnect ?? defaultPolicy,
        reconnectTimer: undefined,
        pendingOpen: undefined,
        userClosed: false,
        openedOnce: false,
        openedAt: undefined,
        attempts: 0,
        lastError: undefined,
        sendSeq: 0,
        ackSeq: 0,
        acks: new Map(),
        expiredAcks: new Map(),
        operations: new Map(),
        calls: new Map(),
        subscriptions: emptySubscriptionBook(),
    };

    return connection;
}

/** Opens the client; a throw here means nothing was ever live, so the entry is rolled back. */
export function openLiveConnection(
    connections: Map<string, LiveConnection>,
    connection: LiveConnection,
    waiting: LiveConnection['pendingOpen'],
): void {
    try {
        connection.client.open();
    } catch (error) {
        const refusal = dialRefusalOf(error);

        connections.delete(connection.request.connectionId);
        connection.pendingOpen = undefined;
        waiting?.reject(refusal);
        throw refusal;
    }
}

/** The retry: the old client goes, a fresh one opens with the request as it is now. */
export function redial(connection: LiveConnection, handlers: LiveConnectionHandlers): void {
    connection.client.dispose();
    connection.lastError = undefined;
    connection.client = clientOf(
        connection.request,
        eventsOf(() => connection, handlers),
        connection.client,
    );
    connection.client.open();
}

/** The states a line goes through on its way out. */
const ENDING: Record<WsClientState, boolean> = {
    closed: true,
    closing: true,
    connecting: false,
    error: true,
    idle: false,
    open: false,
    reconnecting: false,
};

function eventsOf(
    connection: () => LiveConnection,
    handlers: LiveConnectionHandlers,
): AsyncClientEvents {
    return {
        // Once a line has been open, an error of its socket is not the end of it: whether it
        // comes back, and how it ends when it does not, is the retry's to say.
        onState: (state) => {
            const live = connection();

            if (state === 'error' && live.openedOnce) {
                return;
            }

            // What was heard before the line went comes before the news that it did.
            if (ENDING[state]) {
                live.batcher.flush();
            }

            handlers.onState(live, state);
        },
        onMessage: (message) => {
            handlers.onMessage(connection(), message);
        },
        onSent: (frame) => {
            handlers.onSent(connection(), frame);
        },
        onNotice: (notice) => {
            handlers.onNotice(connection(), notice);
        },
        onClose: (code, reason) => {
            handlers.onClosed(connection(), { code, reason });
        },
        // The state push already reports the error; the close that follows says why with it.
        onError: (error) => {
            connection().lastError = error;
        },
    };
}
