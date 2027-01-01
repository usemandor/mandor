import {
    BINARY_ENCODINGS,
    directionBody,
    directionOfBody,
    MESSAGE_DIRECTIONS,
    MESSAGE_PAYLOAD_TYPES,
} from '@mandor/schema';
import { z } from 'zod';

import { toolArguments } from './input-schema.js';
import { JSON_OR_TEXT, JSON_TEXT } from './json-text.js';
import type { WrittenKind } from './item-writes.js';
import { KEEP_FORMAT } from './keep-format.js';

/** Who sends a message, as a tool takes it: the field both kinds of message are sent with. */
const DIRECTION_FIELD = z
    .enum(MESSAGE_DIRECTIONS)
    .optional()
    .describe(
        'Who sends it: outgoing, the client (default), or incoming, the server, as an event it pushes. An export writes outgoing as `action: receive` and incoming as `action: send`, the voice of the server.',
    );

const PAYLOAD_SCHEMA = JSON_TEXT.nullable()
    .optional()
    .describe('The JSON Schema the payload promises, or its text. null takes it away.');

/** What a message of any kind says of itself. */
const ABOUT_FIELDS = {
    description: z
        .string()
        .nullable()
        .optional()
        .describe('What the message is for, in markdown. null takes it away.'),
    tags: z.array(z.string()).optional(),
    keepFormat: KEEP_FORMAT,
};

/** What a message of a transport that carries any payload may say beside its address. */
const SHARED_FIELDS = {
    direction: DIRECTION_FIELD,
    payload: JSON_OR_TEXT.optional().describe(
        'What is sent: text as written, or a JSON one as the JSON. May hold {{variables}}.',
    ),
    payloadType: z
        .enum(MESSAGE_PAYLOAD_TYPES)
        .optional()
        .describe('json when a new message names none.'),
    binaryEncoding: z
        .enum(BINARY_ENCODINGS)
        .optional()
        .describe(
            'How the payload of a binary message is written: text (sent as UTF-8, the default), base64 or hex. Other payload types ignore it.',
        ),
    schema: PAYLOAD_SCHEMA,
    ...ABOUT_FIELDS,
};

/** What a message of a call may say: the client writes it, and it is always JSON. */
const CALL_FIELDS = {
    payload: JSON_OR_TEXT.optional().describe(
        'The request message written to the call, as the JSON or its text. May hold {{variables}}.',
    ),
    schema: PAYLOAD_SCHEMA,
    ...ABOUT_FIELDS,
};

/** Every field is optional: a create starts from a blank message, an update names what changes. */
function inputsOf<T extends z.ZodRawShape, S extends z.ZodRawShape>(own: T, shared: S) {
    return {
        create: toolArguments({
            parent: z.string().describe('The id of the collection or folder it goes in.'),
            name: z.string(),
            ...own,
            ...shared,
        }),
        update: toolArguments({
            id: z.string().describe('The id of the saved message, as list_items gives it.'),
            expectedHash: z.string().describe('The hash get_item or the last write answered.'),
            name: z.string().optional(),
            ...own,
            ...shared,
        }),
    };
}

/** What the two tools of one kind of message take, given the fields only that kind has. */
export function messageInputs<T extends z.ZodRawShape>(own: T) {
    return inputsOf(own, SHARED_FIELDS);
}

/** The same for a message written to a call, which has no direction and no other payload. */
export function callMessageInputs<T extends z.ZodRawShape>(own: T) {
    return inputsOf(own, CALL_FIELDS);
}

const DIRECTED = z.object({ direction: DIRECTION_FIELD });

type Directed = z.infer<typeof DIRECTED>;

/**
 * A kind of message with who sends it. The schema of its file does not name the key, so it is
 * checked, read and written here, or a write would leave it out.
 */
export function directed<T extends { name: string }>(
    written: WrittenKind<T>,
): WrittenKind<T & Directed> {
    return {
        ...written,
        schema: z.intersection(written.schema, DIRECTED),
        parse: (item) => ({ ...written.parse(item), direction: directionOfBody(item.body) }),
        bodyOf: (value) => ({ ...written.bodyOf(value), ...directionBody(value.direction) }),
    };
}
