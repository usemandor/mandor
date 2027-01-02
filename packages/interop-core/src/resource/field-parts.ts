import type {
    GraphqlRequestItem,
    GrpcMessageItem,
    MessageItem,
    MqttMessageItem,
    RequestItem,
    SocketIoMessageItem,
    StompMessageItem,
} from '@mandor/schema';

import type { ConnectionWritten } from './connection-written.js';
import type { PartCode } from './part-names.js';

/**
 * Every field what a request, a message or a connection says can bring, the schemas per status a
 * file of an older version may still hold among them.
 */
type Field =
    | keyof RequestItem
    | keyof GraphqlRequestItem
    | keyof MessageItem
    | keyof SocketIoMessageItem
    | keyof MqttMessageItem
    | keyof StompMessageItem
    | keyof GrpcMessageItem
    | keyof ConnectionWritten
    | 'tags'
    | 'responseSchemas';

/** The part each field is told as. A field without one here does not compile. */
const FIELD_PARTS = {
    auth: 'auth',
    autoConnect: 'autoConnect',
    binaryEncoding: 'binaryEncoding',
    body: 'body',
    bodyRequired: 'body',
    bodySchema: 'body',
    channel: 'channel',
    description: 'description',
    destination: 'destination',
    environmentId: 'environment',
    event: 'event',
    examples: 'response',
    expectAck: 'expectAck',
    graphql: 'graphql',
    grpc: 'grpc',
    handshake: 'handshake',
    headers: 'header',
    keepalive: 'keepalive',
    method: 'url',
    mqtt: 'mqtt',
    name: 'name',
    params: 'params',
    pathParams: 'path',
    payload: 'payload',
    payloadType: 'payloadType',
    properties: 'properties',
    qos: 'qos',
    query: 'query',
    receipt: 'receipt',
    responseSchemas: 'response',
    retain: 'retain',
    retry: 'retry',
    schema: 'schema',
    scripts: 'scripts',
    settings: 'settings',
    socketio: 'socketio',
    sse: 'sse',
    stomp: 'stomp',
    subscriptions: 'subscriptions',
    tags: 'tags',
    topic: 'topic',
    transport: 'transport',
    url: 'url',
    websocket: 'websocket',
} as const satisfies Record<Field, PartCode>;

const PARTS: ReadonlyMap<string, PartCode> = new Map(Object.entries(FIELD_PARTS));

/** The part a field is told as; a key somebody wrote in a file by hand is one more thing. */
export function partOfField(field: string): PartCode {
    return PARTS.get(field) ?? 'other';
}
