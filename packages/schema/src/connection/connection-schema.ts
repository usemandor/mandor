import { z } from 'zod';

import { authConfigSchema } from '../auth/auth-config-schema.js';
import { unkeyedOriginSchema } from '../collection/item-origin-schema.js';
import { entityNameSchema } from '../fields/entity-name-schema.js';
import { slugSchema } from '../fields/slug-schema.js';
import { connectionScriptsSchema } from '../script/own-scripts-schema.js';
import { requestLineSchema } from '../request/request-item-schema.js';
import type { Connection } from './connection.js';
import { CONNECTION_TRANSPORTS, DEFAULT_CONNECTION_TRANSPORT } from './connection-transport.js';
import { connectionUrlSchema, urlMatchesTransport } from './connection-url-schema.js';
import { graphqlOptionsSchema } from './graphql-options.js';
import { handshakeOptionsSchema } from './handshake-options.js';
import { keepaliveOptionsSchema } from './keepalive-options.js';
import { mqttOptionsSchema } from './mqtt-options.js';
import { retryOptionsSchema } from './retry-options.js';
import { socketIoOptionsSchema } from './socketio-options.js';
import { sseOptionsSchema } from './sse-options.js';
import { stompOptionsSchema } from './stomp-options.js';
import { subscriptionEntrySchema } from './subscription-entry.js';
import { websocketOptionsSchema } from './websocket-options.js';
import { withHeaderLines } from './with-header-lines.js';

/** The fields of a connection as this version writes them, for whoever takes only some. */
export const connectionFieldsSchema = z.object({
    id: slugSchema,
    name: entityNameSchema,
    // Connections written before the transport existed read as websocket: the field has a
    // default, so no file on disk ever needs migrating.
    transport: z.enum(CONNECTION_TRANSPORTS).default(DEFAULT_CONNECTION_TRANSPORT),
    url: connectionUrlSchema,
    headers: z.array(requestLineSchema),
    params: z.array(requestLineSchema).optional(),
    environmentId: slugSchema.nullable(),
    description: z.string().optional(),
    auth: authConfigSchema.optional(),
    autoConnect: z.boolean().optional(),
    websocket: websocketOptionsSchema.optional(),
    socketio: socketIoOptionsSchema.optional(),
    graphql: graphqlOptionsSchema.optional(),
    sse: sseOptionsSchema.optional(),
    mqtt: mqttOptionsSchema.optional(),
    stomp: stompOptionsSchema.optional(),
    subscriptions: z.array(subscriptionEntrySchema).optional(),
    retry: retryOptionsSchema.optional(),
    keepalive: keepaliveOptionsSchema.optional(),
    handshake: handshakeOptionsSchema.optional(),
    origin: unkeyedOriginSchema.optional(),
    scripts: connectionScriptsSchema.optional(),
});

const URL_OF_OTHER_TRANSPORT =
    'The scheme of the url is not one its transport dials: websocket and graphql dial ws: or ' +
    'wss:, socket.io and server-sent events dial http: or https:, mqtt dials mqtt:, mqtts:, ' +
    'ws: or wss:, and stomp dials stomp:, stomps:, ws: or wss:';

/**
 * A connection as this version writes it, headers as lines. The pair of transport and url is the
 * rule the file is read by: a websocket dialls ws(s), socket.io dials http(s), as a stream of
 * server-sent events does, and a GraphQL one dials ws(s) too. One transport per connection is
 * what makes the url mean one thing. An empty url says no scheme at all, so it disagrees with
 * neither.
 */
export const connectionAsWrittenSchema = connectionFieldsSchema.superRefine(
    (connection, context) => {
        if (connection.url !== '' && !urlMatchesTransport(connection.transport, connection.url)) {
            context.addIssue({ code: 'custom', message: URL_OF_OTHER_TRANSPORT, path: ['url'] });
        }
    },
);

// A file written before the headers were lines still reads: its records become the lines they
// stood for, so no file on disk needs migrating by hand.
export const connectionSchema = z.preprocess(
    withHeaderLines,
    connectionAsWrittenSchema,
) satisfies z.ZodType<Connection>;
