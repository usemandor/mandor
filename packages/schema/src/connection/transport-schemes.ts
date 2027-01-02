import { CONNECTION_TRANSPORTS, type ConnectionTransport } from './connection-transport.js';

/** The schemes each transport dials, as a url writes them before `://`. */
export const TRANSPORT_SCHEMES: Record<ConnectionTransport, readonly string[]> = {
    graphql: ['ws', 'wss'],
    grpc: ['grpc', 'grpcs'],
    mqtt: ['mqtt', 'mqtts', 'ws', 'wss'],
    socketio: ['http', 'https'],
    sse: ['http', 'https'],
    stomp: ['stomp', 'stomps', 'ws', 'wss'],
    websocket: ['ws', 'wss'],
};

/** The scheme a url written without one is dialed with, by the transport that dials it. */
export const DEFAULT_SCHEME: Record<ConnectionTransport, string> = {
    graphql: 'ws',
    grpc: 'grpc',
    mqtt: 'mqtt',
    socketio: 'http',
    sse: 'http',
    stomp: 'stomp',
    websocket: 'ws',
};

/** `ws://, wss://`: what a person writes, the same in every language. */
export function writtenSchemesOf(transport: ConnectionTransport): string {
    return TRANSPORT_SCHEMES[transport].map((scheme) => `${scheme}://`).join(', ');
}

/** Every transport with what it dials, for the refusals that travel in English. */
export const SCHEME_RULE = CONNECTION_TRANSPORTS.map(
    (transport) => `${transport} dials ${writtenSchemesOf(transport)}`,
).join('; ');
