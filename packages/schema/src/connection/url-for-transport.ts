import type { ConnectionTransport } from './connection-transport.js';

const TO_WEBSOCKET: Record<string, string> = {
    'http://': 'ws://',
    'https://': 'wss://',
    'mqtt://': 'ws://',
    'mqtts://': 'wss://',
    'stomp://': 'ws://',
    'stomps://': 'wss://',
    'grpc://': 'ws://',
    'grpcs://': 'wss://',
};

const TO_HTTP: Record<string, string> = {
    'ws://': 'http://',
    'wss://': 'https://',
    'mqtt://': 'http://',
    'mqtts://': 'https://',
    'stomp://': 'http://',
    'stomps://': 'https://',
    'grpc://': 'http://',
    'grpcs://': 'https://',
};

// A broker behind a WebSocket is as good as a bare one: ws and wss stay as written.
const TO_MQTT: Record<string, string> = {
    'http://': 'mqtt://',
    'https://': 'mqtts://',
    'stomp://': 'mqtt://',
    'stomps://': 'mqtts://',
    'grpc://': 'mqtt://',
    'grpcs://': 'mqtts://',
};

const TO_STOMP: Record<string, string> = {
    'http://': 'stomp://',
    'https://': 'stomps://',
    'mqtt://': 'stomp://',
    'mqtts://': 'stomps://',
    'grpc://': 'stomp://',
    'grpcs://': 'stomps://',
};

const TO_GRPC: Record<string, string> = {
    'http://': 'grpc://',
    'https://': 'grpcs://',
    'ws://': 'grpc://',
    'wss://': 'grpcs://',
    'mqtt://': 'grpc://',
    'mqtts://': 'grpcs://',
    'stomp://': 'grpc://',
    'stomps://': 'grpcs://',
};

/** The plain/secure pairs each transport rewrites, from the scheme found to the one it dials. */
const SCHEMES_OF_TRANSPORT: Record<ConnectionTransport, Record<string, string>> = {
    // A GraphQL socket is a websocket underneath: it dials the same schemes.
    graphql: TO_WEBSOCKET,
    grpc: TO_GRPC,
    mqtt: TO_MQTT,
    websocket: TO_WEBSOCKET,
    socketio: TO_HTTP,
    sse: TO_HTTP,
    stomp: TO_STOMP,
};

/**
 * The url rewritten to the scheme the transport dials, or the same url when it already speaks
 * it — or speaks nothing the transport knows. Changing transport never invents a host; it only
 * moves the url across the plain/secure pair it belongs to.
 */
export function urlForTransport(url: string, transport: ConnectionTransport): string {
    const schemes = Object.entries(SCHEMES_OF_TRANSPORT[transport]);
    const found = schemes.find(([scheme]) => url.startsWith(scheme));

    if (found === undefined) {
        return url;
    }

    const [prefix, replacement] = found;

    return `${replacement}${url.slice(prefix.length)}`;
}
