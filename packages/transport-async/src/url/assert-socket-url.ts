import { SocketUrlError } from './socket-url-error.js';

/** The transports a connection of this app dials, and the schemes each one speaks. */
export type SocketTransport =
    'websocket' | 'socketio' | 'graphql' | 'sse' | 'mqtt' | 'stomp' | 'grpc';

const SCHEMES: Record<SocketTransport, readonly string[]> = {
    graphql: ['ws:', 'wss:'],
    grpc: ['grpc:', 'grpcs:'],
    mqtt: ['mqtt:', 'mqtts:', 'ws:', 'wss:'],
    socketio: ['http:', 'https:'],
    sse: ['http:', 'https:'],
    stomp: ['ws:', 'wss:', 'stomp:', 'stomps:'],
    websocket: ['ws:', 'wss:'],
};

/**
 * The single gate between user input and a dial. Each transport only accepts the schemes it
 * speaks — a websocket and a GraphQL socket dial ws(s), Socket.IO and server-sent events dial
 * http(s), MQTT and STOMP dial ws(s) or a bare socket of their own, gRPC dials grpc(s) — and
 * anything else (`file:`, `javascript:`) never touches a socket. An empty host never survives: the
 * WHATWG parser throws on it for the special schemes, and it is refused here for the rest. The
 * url is not repaired: a user who typed the wrong scheme sees an error. Only its fragment is left
 * out, which never travels and `ws` refuses to dial.
 */
export function assertSocketUrl(transport: SocketTransport, value: string): URL {
    let url: URL;

    try {
        url = new URL(value);
    } catch {
        throw unparsable(transport);
    }

    if (!SCHEMES[transport].includes(url.protocol)) {
        throw otherScheme(transport, url.protocol);
    }

    if (url.hostname === '') {
        throw unparsable(transport);
    }

    url.hash = '';

    return url;
}

/** The scheme is all it names of the url, and what this transport dials instead. */
function otherScheme(transport: SocketTransport, protocol: string): SocketUrlError {
    const dialed = SCHEMES[transport].map((scheme) => `${scheme}//`).join(', ');

    return new SocketUrlError(
        'scheme',
        `refused the scheme ${protocol} for ${transport}: it dials ${dialed}`,
    );
}

function unparsable(transport: SocketTransport): SocketUrlError {
    return new SocketUrlError('unparsable', `refused a ${transport} URL that does not parse`);
}
