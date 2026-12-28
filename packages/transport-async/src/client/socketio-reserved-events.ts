import type { SocketIoVersion } from './socketio-dial.js';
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

export function assertEventFree(version: SocketIoVersion, event: string): void {
    if (RESERVED[version].has(event)) {
        throw new SocketIoReservedEventError(event);
    }
}
