import {
    DEPRECATED_GRAPHQL_WS_PROTOCOL,
    GRAPHQL_TRANSPORT_WS_PROTOCOL,
    MessageType,
} from 'graphql-ws/client';

import { jsonAtAnyDepth } from '../client/json-at-any-depth.js';
import { markWrittenNumbers } from '../client/written-numbers.js';

/** The two protocols a GraphQL socket speaks; each is the name of its subprotocol. */
export type GraphqlProtocol =
    typeof GRAPHQL_TRANSPORT_WS_PROTOCOL | typeof DEPRECATED_GRAPHQL_WS_PROTOCOL;

/** The frames a GraphQL socket carries, named as the timeline names them, whichever protocol. */
export type GraphqlFrameKind =
    | 'init'
    | 'ack'
    | 'connection-error'
    | 'ping'
    | 'pong'
    | 'keepalive'
    | 'start'
    | 'next'
    | 'error'
    | 'complete'
    | 'stop'
    | 'terminate'
    /** Local, never on the wire: an operation the dropped socket left without an answer. */
    | 'lost'
    /** Local, never on the wire: an operation the socket dropped after the server had answered. */
    | 'interrupted';

/** What a frame says, read apart from the protocol that wrote it. */
export type GraphqlEvent = {
    kind: GraphqlFrameKind;
    /** The operation the frame belongs to; the frames of the socket itself belong to none. */
    operationId?: string | undefined;
    payload?: unknown;
};

/**
 * What an operation asks of the server: the document, its variables and which operation runs. The
 * variables go as the caller built them: what a server takes is the caller's to decide.
 */
export type GraphqlPayload = {
    query: string;
    variables?: unknown;
    operationName?: string | undefined;
};

type Speech = {
    /** The wire type of the frame that opens an operation, and of the one that stops it. */
    start: string;
    stop: string;
    /** The wire type of the frames only some protocols say; absent, the protocol never says them. */
    ping: string | undefined;
    terminate: string | undefined;
    /** What each frame read is answered with, at once. */
    answers: Partial<Record<GraphqlFrameKind, { kind: GraphqlFrameKind; type: string }>>;
    /** The kind each wire type read stands for. */
    reads: Record<string, GraphqlFrameKind>;
};

const SPEECH: Record<GraphqlProtocol, Speech> = {
    [GRAPHQL_TRANSPORT_WS_PROTOCOL]: {
        start: MessageType.Subscribe,
        stop: MessageType.Complete,
        ping: MessageType.Ping,
        terminate: undefined,
        answers: { ping: { kind: 'pong', type: MessageType.Pong } },
        reads: {
            [MessageType.ConnectionAck]: 'ack',
            [MessageType.Ping]: 'ping',
            [MessageType.Pong]: 'pong',
            [MessageType.Next]: 'next',
            [MessageType.Error]: 'error',
            [MessageType.Complete]: 'complete',
        },
    },
    // The protocol of `subscriptions-transport-ws`, which the library of this name dropped: its
    // vocabulary is written here, the one place that still speaks it.
    [DEPRECATED_GRAPHQL_WS_PROTOCOL]: {
        start: 'start',
        stop: 'stop',
        ping: undefined,
        terminate: 'connection_terminate',
        answers: {},
        reads: {
            connection_ack: 'ack',
            connection_error: 'connection-error',
            ka: 'keepalive',
            data: 'next',
            error: 'error',
            complete: 'complete',
        },
    },
};

/** The subprotocols a connection offers in its handshake, in the order it prefers them. */
export const OFFERS: Record<'auto' | GraphqlProtocol, GraphqlProtocol[]> = {
    auto: [GRAPHQL_TRANSPORT_WS_PROTOCOL, DEPRECATED_GRAPHQL_WS_PROTOCOL],
    [GRAPHQL_TRANSPORT_WS_PROTOCOL]: [GRAPHQL_TRANSPORT_WS_PROTOCOL],
    [DEPRECATED_GRAPHQL_WS_PROTOCOL]: [DEPRECATED_GRAPHQL_WS_PROTOCOL],
};

/**
 * How a socket speaks once the handshake settled on a subprotocol. The handshake only lets a
 * name through that was offered, so a name outside the table is a server that was never asked:
 * it is spoken to as the modern protocol speaks.
 */
export function speechOf(subprotocol: string): Speech {
    const known: Record<string, Speech> = SPEECH;

    return known[subprotocol] ?? SPEECH[GRAPHQL_TRANSPORT_WS_PROTOCOL];
}

/** A frame as the wire carries it: the type, and the name and the payload when it has them. */
export function graphqlFrameText(type: string, id?: string, payload?: unknown): string {
    return jsonAtAnyDepth({ type, id, payload });
}

function isFrame(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseFrame(text: string): Record<string, unknown> | undefined {
    try {
        const parsed: unknown = JSON.parse(text);

        return isFrame(parsed) ? parsed : undefined;
    } catch {
        return undefined;
    }
}

/** The kind a wire type stands for. Own keys only: the type is the server's word, any word. */
function kindOf(speech: Speech, type: unknown): GraphqlFrameKind | undefined {
    return typeof type === 'string' && Object.hasOwn(speech.reads, type)
        ? speech.reads[type]
        : undefined;
}

/** The operation a frame names: no operation of ours is told by an empty one. */
function operationIdOf(id: unknown): string | undefined {
    return typeof id === 'string' && id !== '' ? id : undefined;
}

/**
 * The payload of a frame with its numbers as the server wrote them, for an answer that hands it
 * back: read again only then, since a `ping` is the one frame answered.
 */
export function writtenPayloadOf(text: string): unknown {
    return parseFrame(markWrittenNumbers(text))?.['payload'];
}

/** What a text frame says in this protocol, or nothing when it is not a frame the protocol says. */
export function readFrame(speech: Speech, text: string): GraphqlEvent | undefined {
    const frame = parseFrame(text);
    const kind = kindOf(speech, frame?.['type']);

    if (frame === undefined || kind === undefined) {
        return undefined;
    }

    return {
        kind,
        operationId: operationIdOf(frame['id']),
        payload: frame['payload'],
    };
}
