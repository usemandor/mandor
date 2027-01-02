/**
 * The parts of a request, a message or a connection a person is told about. Whoever shows one has
 * the words for each, so no key of a file is ever said.
 */
export const PART_CODES = [
    'auth',
    'autoConnect',
    'binaryEncoding',
    'body',
    'channel',
    'description',
    'destination',
    'environment',
    'event',
    'expectAck',
    'graphql',
    'grpc',
    'handshake',
    'header',
    'keepalive',
    'mqtt',
    'name',
    'other',
    'params',
    'path',
    'payload',
    'payloadType',
    'properties',
    'qos',
    'query',
    'receipt',
    'response',
    'retain',
    'retry',
    'schema',
    'scripts',
    'settings',
    'socketio',
    'sse',
    'stomp',
    'subscriptions',
    'tags',
    'topic',
    'transport',
    'url',
    'websocket',
] as const;

export type PartCode = (typeof PART_CODES)[number];

/** One part: what it is, and which row or saved answer when it is one of a list. */
export type PartName = { part: PartCode; detail?: string | undefined };

/** The parts of one request or connection; no name where the note is already its own. */
export type KeptParts = { name?: string | undefined; parts: PartName[] };
