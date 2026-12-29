import type {
    GraphqlRequestItem,
    MessageItem,
    RequestItem,
    SocketIoMessageItem,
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
    environmentId: 'environment',
    event: 'event',
    examples: 'response',
    expectAck: 'expectAck',
    graphql: 'graphql',
    handshake: 'handshake',
    headers: 'header',
    keepalive: 'keepalive',
    method: 'url',
    name: 'name',
    notInheritedResponses: 'inheritedResponses',
    params: 'params',
    pathParams: 'path',
    payload: 'payload',
    payloadType: 'payloadType',
    query: 'query',
    responseSchemas: 'response',
    retry: 'retry',
    schema: 'schema',
    scripts: 'scripts',
    settings: 'settings',
    socketio: 'socketio',
    tags: 'tags',
    transport: 'transport',
    url: 'url',
    websocket: 'websocket',
} as const satisfies Record<Field, PartCode>;

const PARTS: ReadonlyMap<string, PartCode> = new Map(Object.entries(FIELD_PARTS));

/** The part a field is told as; a key somebody wrote in a file by hand is one more thing. */
export function partOfField(field: string): PartCode {
    return PARTS.get(field) ?? 'other';
}
