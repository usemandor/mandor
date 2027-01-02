import type { ActivityRecord } from '../activity/activity-record.js';
import type { SocketFailureReason } from '../client/socket-failure-reason.js';
import type { WsClientState } from '../client/ws-client-state.js';

/** How a socket ended, as the server or the client said it: the close code and its words. */
export type SocketClosure = { code: number; reason: string };

/** Mirrors the `WsStatePush` of `@mandor/ipc` field for field. */
export type ConnectionStatePush = {
    /** What the server answered to the attempt `reason` speaks of, when it said anything. */
    answer?: string;
    attempt?: number;
    /** The server was who disconnected the socket, which is not dialled again. */
    byServer?: boolean;
    /** How the socket the retry push follows ended. Only a retry push says it. */
    closure?: SocketClosure;
    connectionId: string;
    /** The tries ran out on a socket that had been open, and no fatal close ended them. */
    exhausted?: boolean;
    /** Why the attempt a retry push follows could not open. Absent: a live socket dropped. */
    reason?: SocketFailureReason;
    /** The id an open stream asked to go on from. */
    resumedAfter?: string;
    state: WsClientState;
    /** How long a retry waits, said only when the server asked to be waited. */
    waitMs?: number;
};

/** Mirrors the `WsActivityPush` of `@mandor/ipc` field for field. */
export type ConnectionActivityPush = {
    connectionId: string;
    records: ActivityRecord[];
};

/**
 * What the manager reports. Shaped as the pushes of the `SocketManager` port that
 * `@mandor/host` declares, so an app wires the two without mapping code.
 */
export type ConnectionManagerEvents = {
    onState: (push: ConnectionStatePush) => void;
    onActivity: (push: ConnectionActivityPush) => void;
};
