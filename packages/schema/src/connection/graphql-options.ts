import { z } from 'zod';

import { slugSchema } from '../fields/slug-schema.js';

import { CONNECTION_MAXIMA } from './connection-maxima.js';

/**
 * The protocols a GraphQL socket speaks over its subprotocol: `auto` offers both and uses the one
 * the server chose, the modern one first; the other two pin one for a server that takes only it.
 */
export const GRAPHQL_PROTOCOL_CHOICES = ['auto', 'graphql-transport-ws', 'graphql-ws'] as const;

export type GraphqlProtocolChoice = (typeof GRAPHQL_PROTOCOL_CHOICES)[number];

/**
 * The settings a GraphQL connection carries beside its url. Every field stands alone: a file may
 * name one and not the others, and what is absent is the default, so a hand-written file stays
 * readable no matter which half of it was edited.
 */
export type GraphqlOptions = {
    /** Which protocol the socket speaks. Absent is `auto`. */
    protocol?: GraphqlProtocolChoice | undefined;
    /** The JSON object the server is greeted with, `{{vars}}` allowed. Empty greets with none. */
    connectionParams?: string | undefined;
    /** How long the server may take to confirm the greeting before the socket is closed. */
    ackTimeoutMs?: number | undefined;
    /** The id of a schema saved in the workspace; absent asks the server by introspection. */
    schema?: string | undefined;
};

export const graphqlOptionsSchema = z.object({
    protocol: z.enum(GRAPHQL_PROTOCOL_CHOICES).optional(),
    connectionParams: z.string().optional(),
    ackTimeoutMs: z
        .number()
        .int()
        .positive()
        .max(CONNECTION_MAXIMA.graphql.ackTimeoutMs)
        .optional(),
    schema: slugSchema.optional(),
});

/** What a connection without options of its own dials with. */
export const DEFAULT_GRAPHQL_OPTIONS = {
    protocol: 'auto',
    connectionParams: '',
    ackTimeoutMs: 10_000,
} satisfies GraphqlOptions;
