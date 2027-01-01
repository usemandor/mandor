import type { ConnectionTransport } from '@mandor/schema';

const KINDS = ['message', 'socketio', 'mqtt', 'stomp', 'grpc-message', 'operation'] as const;

/** What the composer of a connection takes from the collection. */
export type ComposedKind = (typeof KINDS)[number];

/** The kinds that are a message: a payload, and whatever its transport addresses it by. */
export type MessageKind = Exclude<ComposedKind, 'operation'>;

/**
 * The transports each kind of item admits. The one place that says which connection serves what:
 * where an item opens, where it can be sent and which connections can be made for it all read it.
 */
const ADMITTED: Readonly<Record<ComposedKind, readonly ConnectionTransport[]>> = {
    message: ['websocket'],
    socketio: ['socketio'],
    mqtt: ['mqtt'],
    stomp: ['stomp'],
    'grpc-message': ['grpc'],
    operation: ['graphql'],
};

/** Which message each kind of item is, and none for the one that is not a message. */
const MESSAGE_KINDS: Readonly<Record<ComposedKind, MessageKind | undefined>> = {
    message: 'message',
    socketio: 'socketio',
    mqtt: 'mqtt',
    stomp: 'stomp',
    'grpc-message': 'grpc-message',
    operation: undefined,
};

/** Whether a connection of this transport can send this kind of item. */
export function serves(transport: ConnectionTransport, kind: ComposedKind): boolean {
    return ADMITTED[kind].includes(transport);
}

/** What takes an item of this kind of the collection; none for one no connection takes. */
export function composedKindNamed(itemKind: string): ComposedKind | undefined {
    return KINDS.find((kind) => kind === itemKind);
}

/** The message a kind of item of the collection is; none for an item that is not a message. */
export function messageKindNamed(itemKind: string): MessageKind | undefined {
    return Object.values(MESSAGE_KINDS).find((kind) => kind === itemKind);
}

/** What a connection of this transport has mounted and sends; none for one that only listens. */
export function composedKindOf(transport: ConnectionTransport): ComposedKind | undefined {
    return KINDS.find((kind) => serves(transport, kind));
}

/** The message a connection of this transport composes; none when it sends something else. */
export function messageKindOf(transport: ConnectionTransport): MessageKind | undefined {
    const kind = composedKindOf(transport);

    return kind === undefined ? undefined : MESSAGE_KINDS[kind];
}
