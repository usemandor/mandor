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
    help: 'handshakeAuthHelp' | 'mqttAuthHelp';
    schemes: readonly ConcreteAuth['type'][];
};

const HTTP_AUTH: HandshakeAuth = { help: 'handshakeAuthHelp', schemes: HANDSHAKE_SCHEMES };

/** The auth each transport opens with: a broker takes a user name and a password of its own. */
export const HANDSHAKE_AUTH: Readonly<Record<ConnectionTransport, HandshakeAuth>> = {
    graphql: HTTP_AUTH,
    mqtt: { help: 'mqttAuthHelp', schemes: ['none', 'basic'] },
    socketio: HTTP_AUTH,
    sse: HTTP_AUTH,
    websocket: HTTP_AUTH,
};
