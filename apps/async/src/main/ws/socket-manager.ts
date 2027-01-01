import type {
    ActivityRecord,
    WsAcknowledgeRequest,
    WsAcknowledgement,
    WsCloseRequest,
    WsRetryNowRequest,
    WsStatePush,
} from '@mandor/ipc';
import type {
    SocketOpenRequest,
    SocketSendRequest,
    SocketStartOperation,
    SocketSubscription,
} from '@mandor/runner';
import type { GrpcCalls } from '@mandor/transport-async';

type SocketStopOperation = { connectionId: string; operationId: string };

type SocketUnsubscribe = { connectionId: string; destination: string };

type SocketActivityPush = {
    connectionId: string;
    records: ActivityRecord[];
};

/** What the port reports back. Both arrive already shaped as the push of their channel. */
export type SocketManagerEvents = {
    onState: (push: WsStatePush) => void;
    onActivity: (push: SocketActivityPush) => void;
};

/**
 * The sockets, as the host sees them. The host declares this port and never implements it:
 * choosing a transport belongs to `apps/*`, and a package that imports one has decided for
 * every app that will ever use it.
 *
 * What lives behind here is the map of live connections, the bounded buffer of each one and
 * the batching that keeps a busy socket from becoming one IPC per frame. The host only
 * validates what the renderer sent, routes it, and forwards what comes back.
 */
export type SocketManager = {
    open: (request: SocketOpenRequest) => Promise<void>;
    send: (request: SocketSendRequest) => Promise<void>;
    close: (request: WsCloseRequest) => Promise<void>;
    /** Cancels the wait of a pending reconnect and opens again now. A no-op with none waiting. */
    retryNow: (request: WsRetryNowRequest) => Promise<void>;
    /** Asks every open socket whether it is still there, and dials the waiting ones now. */
    checkLines: () => void;
    /** Starts an operation; a silent one settles with what the server answered. */
    startOperation: (request: SocketStartOperation) => Promise<unknown>;
    stopOperation: (request: SocketStopOperation) => Promise<void>;
    /** The calls of its gRPC connections, and the open channel of each. */
    calls: Pick<GrpcCalls, 'channel' | 'start' | 'send' | 'end' | 'cancel'>;
    /** Asks a broker for a filter, and settles with its answer. */
    subscribe: (request: SocketSubscription & { connectionId: string }) => Promise<unknown>;
    unsubscribe: (request: SocketUnsubscribe) => Promise<void>;
    /** What the next line of a connection that is away is to ask for. */
    rememberSubscription: (
        request: SocketUnsubscribe & { subscription?: SocketSubscription | undefined },
    ) => void;
    /** Takes, or turns down, a message a broker waits an answer for. */
    acknowledge: (request: WsAcknowledgeRequest) => Promise<WsAcknowledgement>;
    /** Teardown answers nobody, so it does not hand back a promise for nobody to await. */
    disposeAll: () => void;
};

/** How the app hands its transport over: the host gives the events, the app gives the port. */
export type CreateSocketManager = (events: SocketManagerEvents) => SocketManager;
