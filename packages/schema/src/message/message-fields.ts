import { z } from 'zod';

import { entityNameSchema } from '../fields/entity-name-schema.js';
import { BINARY_ENCODINGS, type BinaryEncoding } from './binary-encoding.js';
import { MESSAGE_PAYLOAD_TYPES, type MessagePayloadType } from './message-payload-type.js';

/** What a message of any transport carries, whatever it is addressed by. */
export type MessageFields = {
    name: string;
    /** What gets sent, kept as written: `{{var}}` travels to disk and resolves on the way out. */
    payload: string;
    /**
     * What this message is for, in markdown. It is read and written in the strip of the item and
     * it opens no tab of its own; absent until somebody writes it, because empty is not a text.
     */
    description?: string | undefined;
    payloadType: MessagePayloadType;
    /** How a binary payload is written; absent is the text whose bytes go out. */
    binaryEncoding?: BinaryEncoding | undefined;
    /**
     * The JSON Schema this payload promises to meet, kept as written: the text is the contract.
     * Absent while nobody writes one, and a payload with no schema is checked by nobody.
     */
    schema?: string | undefined;
};

/** The same fields as zod reads them, spread into the schema of each kind of message. */
export const MESSAGE_FIELDS_SHAPE = {
    name: entityNameSchema,
    payload: z.string().default(''),
    description: z.string().optional(),
    payloadType: z.enum(MESSAGE_PAYLOAD_TYPES).default('json'),
    binaryEncoding: z.enum(BINARY_ENCODINGS).optional(),
    schema: z.string().default(''),
};
