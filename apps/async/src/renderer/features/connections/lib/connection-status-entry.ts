import type { WsState, WsStatePush } from '@mandor/ipc';

import type { ConnectionStatus, NewActivityEntry } from '../../../activity/activity-entry.js';

/** Whether the socket was up in this state: leaving it for `closed` is a disconnection. */
const UP: Record<WsState, boolean> = {
    closed: false,
    closing: true,
    connecting: false,
    error: false,
    idle: false,
    open: true,
    reconnecting: false,
};

/**
 * The line a change of state writes, read from where the socket arrives. It comes up whenever it
 * reaches `open`; it goes down only when it closes from up — a socket that failed on the way is
 * a fault, and the fault already says so.
 */
const STATUS_OF_STATE: Record<WsState, (previous: WsState) => ConnectionStatus | undefined> = {
    closed: (previous) => (UP[previous] ? 'disconnected' : undefined),
    closing: () => undefined,
    connecting: () => undefined,
    error: () => undefined,
    idle: () => undefined,
    open: () => 'connected',
    reconnecting: () => undefined,
};

/** Whether a change of state brought the socket up or down, or nothing on the way there. */
export function connectionStatusOf(previous: WsState, next: WsState): ConnectionStatus | undefined {
    return STATUS_OF_STATE[next](previous);
}

/**
 * The entry a state push writes on the timeline when the socket comes up or goes down, or
 * nothing when the change is a step on the way. `said` is what the push adds to the state.
 */
export function connectionStatusEntry(
    previous: WsState,
    next: WsState,
    at: number = Date.now(),
    said: Pick<WsStatePush, 'byServer' | 'resumedAfter'> = {},
): NewActivityEntry | undefined {
    const status = connectionStatusOf(previous, next);
    const { byServer, resumedAfter } = said;

    if (status === undefined) {
        return undefined;
    }

    const detail = {
        status,
        ...(byServer === undefined ? {} : { byServer }),
        ...(resumedAfter === undefined ? {} : { resumedAfter }),
    };

    return { at, bytes: 0, detail, kind: 'connection-status' };
}
