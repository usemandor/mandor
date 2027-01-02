import type { SocketIoVersion } from './socketio-version.js';
import { SocketIoReservedEventError } from './socketio-reserved-event-error.js';

/**
 * The names each client keeps for its own life: the v4 one throws on emitting them, and the v2
 * one raises them on itself without sending a thing.
 */
const RESERVED: Record<SocketIoVersion, ReadonlySet<string>> = {
    v2: new Set([
        'connect',
        'connect_error',
        'connect_timeout',
        'connecting',
        'disconnect',
        'error',
        'ping',
        'pong',
        'reconnect',
        'reconnect_attempt',
        'reconnect_error',
        'reconnect_failed',
        'reconnecting',
    ]),
    v4: new Set([
        'connect',
        'connect_error',
        'disconnect',
        'disconnecting',
        'newListener',
        'removeListener',
    ]),
};

/** Whether the clients of this version keep the name for themselves. */
export function isReservedEvent(version: SocketIoVersion, event: string | number): boolean {
    return RESERVED[version].has(String(event));
}

export function assertEventFree(version: SocketIoVersion, event: string): void {
    if (isReservedEvent(version, event)) {
        throw new SocketIoReservedEventError(event);
    }
}
