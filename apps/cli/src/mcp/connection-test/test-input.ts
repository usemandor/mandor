import { z } from 'zod';

import { RUN_INPUT } from '../agent-run.js';
import { toolArguments } from '../input-schema.js';

/** How many saved messages one test sends. */
const MOST_SENDS = 50;

const WAIT_FOR = z.strictObject({
    messages: z
        .number()
        .int()
        .min(1)
        .max(100)
        .optional()
        .describe('How many incoming messages to wait for; 1 when only "event" is written.'),
    event: z
        .string()
        .min(1)
        .optional()
        .describe(
            'socketio, sse, mqtt and stomp only: counts the incoming messages of this event, acks aside. mqtt: a topic or a filter with + or #. stomp: a destination, as the message names it or as a subscription asked for it.',
        ),
});

export type WaitFor = z.infer<typeof WAIT_FOR>;

/** What an agent asks a connection test for. */
export const TEST_INPUT = toolArguments({
    id: z.string().describe('The id of a connection, as list_connections gives it.'),
    environment: z
        .string()
        .optional()
        .describe(
            'The environment, by its name or its id. Absent takes the one of the connection, else the default one.',
        ),
    variables: RUN_INPUT.shape.variables,
    send: z
        .array(z.string())
        .max(MOST_SENDS)
        .optional()
        .describe(
            'Ids of saved items of the same workspace, sent in this order once it is open: messages for websocket, Socket.IO messages for socketio, MQTT messages for mqtt, STOMP messages for stomp, operations for graphql, gRPC messages for grpc (each goes to its method; those of a client or bidi streaming method share one call, whose sending ends after the last; a bidi one with "waitFor" ends once it is met or after 2 s of silence). An sse connection only receives: send nothing to it.',
        ),
    strict: z
        .boolean()
        .optional()
        .describe(
            'Also fails the test when something sent or received differs from the schema of its message, or that schema could not check it; without tests, also a GraphQL operation the server refused, or a gRPC status other than OK.',
        ),
    waitFor: WAIT_FOR.optional().describe(
        'When to stop listening, checked once everything was sent: incoming messages, results of operations for graphql, or messages of the calls for grpc.',
    ),
    timeoutMs: z
        .number()
        .int()
        .min(100)
        .max(60_000)
        .default(10_000)
        .describe('The most the whole test lasts, from the dial to the last message.'),
});

export type TestInput = z.infer<typeof TEST_INPUT>;
