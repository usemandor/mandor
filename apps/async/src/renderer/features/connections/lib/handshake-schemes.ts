import type { ConcreteAuth, ConnectionTransport } from '@mandor/schema';

/**
 * The auth schemes the handshake of a connection applies. The socket opens once: there is no
 * challenge to answer, as Digest needs, and no signer behind it, as an AWS signature needs.
 */
export const HANDSHAKE_SCHEMES: readonly ConcreteAuth['type'][] = [
    'none',
    'basic',
    'bearer',
    'apikey',
    'oauth2-client-credentials',
    'oauth2-code-pkce',
];

type HandshakeAuth = {
    /** What a scheme does where no HTTP request carries it. */
    descriptions?: { basic: 'describeBasicConnect' };
    help: 'brokerAuthHelp' | 'callAuthHelp' | 'handshakeAuthHelp';
    schemes: readonly ConcreteAuth['type'][];
};

const HTTP_AUTH: HandshakeAuth = { help: 'handshakeAuthHelp', schemes: HANDSHAKE_SCHEMES };

const BROKER_AUTH: HandshakeAuth = {
    descriptions: { basic: 'describeBasicConnect' },
    help: 'brokerAuthHelp',
    schemes: ['none', 'basic'],
};

/** A channel opens with no request of its own: the auth goes with each call. */
const CALL_AUTH: HandshakeAuth = { help: 'callAuthHelp', schemes: HANDSHAKE_SCHEMES };

/** The auth each transport opens with: a broker takes a user name and a password of its own. */
export const HANDSHAKE_AUTH: Readonly<Record<ConnectionTransport, HandshakeAuth>> = {
    graphql: HTTP_AUTH,
    grpc: CALL_AUTH,
    mqtt: BROKER_AUTH,
    socketio: HTTP_AUTH,
    sse: HTTP_AUTH,
    stomp: BROKER_AUTH,
    websocket: HTTP_AUTH,
};
