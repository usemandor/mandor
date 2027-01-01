import {
    graphqlBlockSchema,
    grpcBlockSchema,
    responseCookieSchema,
    responseHeaderRowSchema,
} from '@mandor/schema';
import { z } from 'zod';

import { AUTH } from './auth-input.js';
import { BODY } from './body-schema.js';
import { toolArguments } from './input-schema.js';
import { JSON_OR_TEXT, JSON_TEXT } from './json-text.js';
import { LINES } from './line-schema.js';
import { outlinedList } from './outlined.js';
import { SETTINGS } from './request-fields.js';

/** What an example changes of its request: what it leaves out is the request's. */
const OVERRIDES = z.strictObject({
    query: LINES,
    headers: LINES.describe('Lines, as query takes them.'),
    pathParams: LINES.describe('Lines, as query takes them.'),
    body: BODY.optional().describe('Of a request of HTTP only, as update_request takes it.'),
    graphql: graphqlBlockSchema.strict().optional().describe('Of a GraphQL request only.'),
    grpc: grpcBlockSchema.strict().optional().describe('Of a gRPC request only.'),
    auth: AUTH.optional(),
    settings: SETTINGS.optional(),
    description: z.string().optional(),
});

/** A header a response is expected to have: its row, or only the name and the value. */
const HEADER = z.union([
    toolArguments({ ...responseHeaderRowSchema.shape, schema: JSON_TEXT.optional() }),
    z.tuple([z.string(), z.string()]),
]);

/** What keeps the example written, the read of it, and the example by its name. */
export const EXAMPLE_TARGET = {
    id: z.string().describe('The id of a request.'),
    expectedHash: z.string().describe('The hash get_item or the last write answered.'),
    name: z.string().min(1).describe('The name of the example; a new name adds one.'),
};

/** What a response says: an example of a request, or one many requests share. */
export const ANSWER_FIELDS = {
    status: z.string().optional().describe('As text: "200", "404", "default". A new one is 200.'),
    contentType: z.string().optional().describe('A new one is application/json.'),
    body: JSON_OR_TEXT.optional().describe('The response body: text, or a JSON one as the JSON.'),
    description: z
        .string()
        .nullable()
        .optional()
        .describe('What this response is. An OpenAPI document shows it. null takes it away.'),
    responseDescription: z
        .string()
        .nullable()
        .optional()
        .describe(
            'What every response of this status is, when it has several examples: write it on one of them. null takes it away.',
        ),
    headers: z
        .array(HEADER)
        .nullable()
        .optional()
        .describe(
            'The response headers, {name, value, description?, schema?} or [name, value] each. null takes them away.',
        ),
    cookies: z
        .array(responseCookieSchema.strict())
        .nullable()
        .optional()
        .describe('The cookies the response sets. null takes them away.'),
    schema: JSON_TEXT.nullable()
        .optional()
        .describe('The JSON Schema of the response, or its text. null takes it away.'),
};

/** What an example says: the response it answers with, and what the request sends to get it. */
const EXAMPLE_FIELDS = {
    ...ANSWER_FIELDS,
    request: OVERRIDES.nullable()
        .optional()
        .describe('What the request sends otherwise to get this response. Sent whole.'),
};

/** What save_example takes: the example by its name, and only the fields it changes. */
export const SAVE_EXAMPLE_INPUT = toolArguments({
    ...EXAMPLE_TARGET,
    newName: z.string().min(1).optional().describe('Renames the example.'),
    ...EXAMPLE_FIELDS,
    shared: z
        .union([z.string().min(1), z.literal(false)])
        .optional()
        .describe(
            'The name of a shared response: the example calls it, and is made into one when none has the name. false gives a shared one its own copy.',
        ),
});

const NEW_EXAMPLE = z.strictObject({
    name: z.string().min(1),
    ...EXAMPLE_FIELDS,
    shared: z.string().min(1).optional(),
});

/** The examples a request is made with, told in one line: save_example lists their fields. */
export const NEW_EXAMPLES = outlinedList(
    'Each as save_example takes it, without id and expectedHash: {name, status? (text), contentType?, body?, description?, responseDescription?, headers? [{name, value, description?, schema?} or [name, value]], cookies?, schema?, request?}, or {name, shared} with the name of a shared response in both.',
    z.array(NEW_EXAMPLE),
).optional();

/** An example as save_example was asked for it, its request still out. */
export type ExampleSent = Omit<z.infer<typeof SAVE_EXAMPLE_INPUT>, 'id' | 'expectedHash'>;
