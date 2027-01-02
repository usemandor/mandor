import {
    CONNECTION_TRANSPORTS,
    graphqlOptionsSchema,
    grpcOptionsSchema,
    handshakeOptionsSchema,
    keepaliveOptionsSchema,
    mqttOptionsSchema,
    retryOptionsSchema,
    socketIoOptionsSchema,
    sseOptionsSchema,
    stompOptionsSchema,
    subscriptionEntrySchema,
    websocketOptionsSchema,
    SCHEME_RULE,
} from '@mandor/schema';
import { z } from 'zod';

import { AUTH } from './auth-input.js';
import { toolArguments } from './input-schema.js';
import { LINES, LINES_OUTLINE } from './line-schema.js';
import { CONNECTION_SCRIPTS } from './script-schemas.js';

const MQTT = mqttOptionsSchema.extend({
    will: mqttOptionsSchema.shape.will.unwrap().strict().optional(),
    userProperties: LINES.unwrap().optional(),
});

const STOMP = stompOptionsSchema.extend({ connectHeaders: LINES.unwrap().optional() });

const STOMP_SUBSCRIPTION = subscriptionEntrySchema.shape.stomp
    .unwrap()
    .extend({ headers: LINES.unwrap().optional() })
    .strict();

const SUBSCRIPTION = subscriptionEntrySchema
    .extend({
        mqtt: subscriptionEntrySchema.shape.mqtt.unwrap().strict().optional(),
        stomp: STOMP_SUBSCRIPTION.optional(),
    })
    .strict();

/**
 * What a connection may say beside its name, every field optional: an update names what changes,
 * and `null` takes one away. It is everything the dialog of the app edits, each group of settings
 * sent whole.
 */
const CONNECTION_FIELDS = {
    url: z.string().optional().describe(`${SCHEME_RULE}. May hold {{variables}}.`),
    transport: z
        .enum(CONNECTION_TRANSPORTS)
        .optional()
        .describe('websocket when a new connection names none.'),
    environment: z
        .string()
        .nullable()
        .optional()
        .describe(
            'The environment it resolves against, by name or id. null: the one of the window.',
        ),
    headers: LINES.unwrap().optional().describe(`The headers of the handshake. ${LINES_OUTLINE}`),
    params: LINES.unwrap()
        .optional()
        .describe(
            'The query the connection dials with, after what the url carries; lines like headers.',
        ),
    description: z
        .string()
        .nullable()
        .optional()
        .describe('What the connection is for, in markdown.'),
    auth: AUTH.nullable().optional().describe('Absent inherits the workspace.'),
    autoConnect: z
        .boolean()
        .nullable()
        .optional()
        .describe('Whether restoring the window of the app opens it again.'),
    graphql: graphqlOptionsSchema
        .strict()
        .nullable()
        .optional()
        .describe(
            'Of a graphql connection: protocol, connectionParams (JSON text, may hold {{variables}}), ackTimeoutMs, schema (the id of a saved schema).',
        ),
    websocket: websocketOptionsSchema
        .strict()
        .nullable()
        .optional()
        .describe(
            'Of a websocket or graphql connection: subprotocols, maximumMessageSizeKiB, verifyCertificate.',
        ),
    socketio: socketIoOptionsSchema
        .strict()
        .nullable()
        .optional()
        .describe(
            'Of a socketio connection: namespace, enginePath, engineTransport, auth (the auth of the handshake), disabledAuth, ackTimeoutMs, version, maximumMessageSizeKiB, verifyCertificate.',
        ),
    sse: sseOptionsSchema
        .strict()
        .nullable()
        .optional()
        .describe(
            'Of an sse connection, which only receives: maximumMessageSizeKiB (the largest event), verifyCertificate.',
        ),
    mqtt: MQTT.strict()
        .nullable()
        .optional()
        .describe(
            'Of an mqtt connection: version (5 or 3.1.1), clientId, cleanStart, sessionExpirySeconds, keepaliveSeconds, will {topic, payload, qos, retain, delaySeconds}, userProperties, alpn, maximumMessageSizeKiB, verifyCertificate. Its username and password go in auth, type basic.',
        ),
    stomp: STOMP.strict()
        .nullable()
        .optional()
        .describe(
            'Of a stomp connection: version (negotiate, 1.2, 1.1 or 1.0), host (the virtual host), connectHeaders (lines of the CONNECT frame, as a token or a client-id), heartbeatOutMs, heartbeatInMs (0 turns a beat off), maximumMessageSizeKiB, verifyCertificate. Its login and passcode go in auth, type basic.',
        ),
    grpc: grpcOptionsSchema
        .strict()
        .nullable()
        .optional()
        .describe(
            'Of a grpc connection: definition (the id of a saved one, list_grpc_definitions; without it the server is asked through reflection), authority, deadlineMs, includeDefaults, keepaliveMs, maximumMessageSizeKiB, verifyCertificate. Its headers are the metadata of every call.',
        ),
    subscriptions: z
        .array(SUBSCRIPTION)
        .nullable()
        .optional()
        .describe(
            'Of an mqtt or stomp connection, what it asks for when it opens, the whole list: {destination, enabled, color} and, of mqtt, mqtt: {qos, noLocal, retainAsPublished, retainHandling}; of stomp, stomp: {ack (auto, client or client-individual), headers}.',
        ),
    retry: retryOptionsSchema
        .strict()
        .nullable()
        .optional()
        .describe('How it comes back when the server hangs up.'),
    keepalive: keepaliveOptionsSchema
        .strict()
        .nullable()
        .optional()
        .describe(
            'Whether it pings while quiet. An sse connection probes the line: only intervalMs.',
        ),
    handshake: handshakeOptionsSchema
        .strict()
        .nullable()
        .optional()
        .describe('How long it may take to open, and encodeUrl.'),
    scripts: CONNECTION_SCRIPTS.nullable()
        .optional()
        .describe(
            'JavaScript run on connect and on each message. Mandor runs a script only once the person approves it.',
        ),
};

export const CREATE_CONNECTION_INPUT = toolArguments({
    workspace: z.string().describe('The Realtime workspace, by its name or its id.'),
    name: z.string(),
    ...CONNECTION_FIELDS,
});

export const UPDATE_CONNECTION_INPUT = toolArguments({
    id: z.string().describe('The id list_connections gives.'),
    expectedHash: z.string().describe('The hash list_connections or the last write answered.'),
    name: z.string().optional(),
    ...CONNECTION_FIELDS,
});
