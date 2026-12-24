import type { ConnectionTransport } from '@mandor/schema';

const KINDS = ['message', 'operation'] as const;

/** What the composer of a connection takes from the collection. */
export type ComposedKind = (typeof KINDS)[number];

/**
 * The transports each kind of item admits. The one place that says which connection serves what:
 * where an item opens, where it can be sent and which connections can be made for it all read it.
 */
const ADMITTED: Readonly<Record<ComposedKind, readonly ConnectionTransport[]>> = {
    message: ['websocket', 'socketio'],
    operation: ['graphql'],
};

/** The transports that send this kind of item. */
export function admittedBy(kind: ComposedKind): readonly ConnectionTransport[] {
    return ADMITTED[kind];
}

/** Whether a connection of this transport can send this kind of item. */
export function serves(transport: ConnectionTransport, kind: ComposedKind): boolean {
    return ADMITTED[kind].includes(transport);
}

/** What a connection of this transport has mounted and sends. */
export function composedKindOf(transport: ConnectionTransport): ComposedKind {
    return KINDS.find((kind) => serves(transport, kind)) ?? 'message';
}
