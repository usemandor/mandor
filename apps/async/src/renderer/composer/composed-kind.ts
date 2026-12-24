import type { ConnectionTransport } from '@mandor/schema';

/** What the composer of a connection takes from the collection. */
export type ComposedKind = 'message' | 'operation';

/**
 * What each transport can send, and so what its connection has mounted. A table the transports
 * are looked up in: a transport that learns operations later is one row here and nowhere else.
 */
const COMPOSED_KINDS: Readonly<Record<ConnectionTransport, ComposedKind>> = {
    graphql: 'operation',
    socketio: 'message',
    websocket: 'message',
};

/** What a connection of this transport has mounted and sends. */
export function composedKindOf(transport: ConnectionTransport): ComposedKind {
    return COMPOSED_KINDS[transport];
}
