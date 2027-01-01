import type { Degradation, PartCode, PartName } from '@mandor/interop-core';

/** What each part of a request or a connection is called; the row or answer goes after. */
const PART_WORDS: Record<PartCode, string> = {
    auth: 'auth',
    autoConnect: 'auto connect',
    binaryEncoding: 'binary encoding',
    body: 'body',
    channel: 'channel',
    description: 'description',
    destination: 'destination',
    environment: 'environment',
    event: 'event',
    expectAck: 'ack',
    graphql: 'GraphQL',
    grpc: 'gRPC',
    handshake: 'handshake',
    header: 'header',
    keepalive: 'keepalive',
    mqtt: 'MQTT',
    name: 'name',
    other: 'another field',
    params: 'query',
    path: 'path',
    payload: 'payload',
    payloadType: 'payload type',
    properties: 'properties',
    qos: 'QoS',
    query: 'query',
    receipt: 'receipt',
    response: 'response',
    retain: 'retain',
    retry: 'retries',
    schema: 'schema',
    scripts: 'scripts',
    settings: 'settings',
    socketio: 'Socket.IO',
    sse: 'Server-Sent Events',
    stomp: 'STOMP',
    subscriptions: 'subscriptions',
    tags: 'tags',
    topic: 'topic',
    transport: 'transport',
    url: 'URL',
    websocket: 'WebSocket',
};

function partText({ part, detail }: PartName): string {
    return detail === undefined ? PART_WORDS[part] : `${PART_WORDS[part]} ${detail}`;
}

/** The parts a note keeps, each request named when the note speaks of more than its own. */
export function keptText(kept: NonNullable<Degradation['kept']>): string {
    return kept
        .map(({ name, parts }) => {
            const said = parts.map(partText).join(', ');

            return name === undefined ? said : `${name}: ${said}`;
        })
        .join('; ');
}
