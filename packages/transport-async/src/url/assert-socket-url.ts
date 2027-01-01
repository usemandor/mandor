import { SocketUrlError } from './socket-url-error.js';

/** The transports a connection of this app dials, and the schemes each one speaks. */
export type SocketTransport = 'websocket' | 'socketio' | 'graphql' | 'sse' | 'stomp';

const SCHEMES: Record<SocketTransport, readonly string[]> = {
    graphql: ['ws:', 'wss:'],
    socketio: ['http:', 'https:'],
    sse: ['http:', 'https:'],
    stomp: ['ws:', 'wss:', 'stomp:', 'stomps:'],
    websocket: ['ws:', 'wss:'],
};

/**
 * The single gate between user input and a dial. Each transport only accepts the schemes it
 * speaks — a websocket and a GraphQL socket dial ws(s), Socket.IO and server-sent events dial
 * http(s), STOMP dials ws(s) or a bare socket as stomp(s) — and anything else (`file:`,
 * `javascript:`) never touches a socket. Nor does an address with no host. The url is not repaired: a user
 * who typed the wrong scheme sees an error. Only its fragment is left out, which never travels
 * and `ws` refuses to dial.
 */
export function assertSocketUrl(transport: SocketTransport, value: string): URL {
    let url: URL;

    try {
        url = new URL(value);
    } catch {
        throw new SocketUrlError('unparsable', `refused a ${transport} URL that does not parse`);
    }

    if (!SCHEMES[transport].includes(url.protocol)) {
        throw new SocketUrlError('scheme', `refused the scheme ${url.protocol} for ${transport}`);
    }

    // `stomp:` is no scheme the parser knows, so it lets one through with no host at all.
    if (url.hostname === '') {
        throw new SocketUrlError('unparsable', `refused a ${transport} URL with no host`);
    }

    url.hash = '';

    return url;
}
