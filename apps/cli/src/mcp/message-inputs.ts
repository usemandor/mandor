import { MESSAGE_PAYLOAD_TYPES } from '@mandor/schema';
import { z } from 'zod';

/** What a message of any transport may say beside what it is addressed by. */
const SHARED_FIELDS = {
    payload: z.string().optional().describe('What is sent, as written. May hold {{variables}}.'),
    payloadType: z
        .enum(MESSAGE_PAYLOAD_TYPES)
        .optional()
        .describe('json when a new message names none.'),
    schema: z
        .string()
        .nullable()
        .optional()
        .describe('The JSON Schema the payload promises, as text. null takes it away.'),
    description: z
        .string()
        .nullable()
        .optional()
        .describe('What the message is for, in markdown. null takes it away.'),
    tags: z.array(z.string()).optional(),
};

/**
 * What the two tools of one kind of message take, given the fields only that kind has. Every field
 * is optional: a create starts from a blank message, an update changes only what it names.
 */
export function messageInputs<T extends z.ZodRawShape>(own: T) {
    return {
        create: z.strictObject({
            parent: z.string().describe('The id of the collection or folder it goes in.'),
            name: z.string(),
            ...own,
            ...SHARED_FIELDS,
        }),
        update: z.strictObject({
            id: z.string(),
            expectedHash: z.string().describe('The hash get_item or the last write answered.'),
            name: z.string().optional(),
            ...own,
            ...SHARED_FIELDS,
        }),
    };
}
