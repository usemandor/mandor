import type { RequestBodyType } from '@mandor/schema';
import { z } from 'zod';

import { toolArguments } from './input-schema.js';
import { JSON_TEXT } from './json-text.js';
import { LINE } from './line-schema.js';
import { outlinedObject } from './outlined.js';

/** The id of a file field or a binary body, as an agent hands back what it read. */
const LOCAL = z.strictObject({ id: z.string() }).optional();

/**
 * The body of a request as an agent sends it: each type takes its own fields and no other. Only
 * what it names is checked here; what each field may hold is checked with the whole request.
 */
const BODY_BY_TYPE = z.discriminatedUnion('type', [
    toolArguments({ type: z.literal('none') }),
    toolArguments({ type: z.literal('json'), content: JSON_TEXT.optional() }),
    toolArguments({ type: z.enum(['text', 'xml']), content: z.string().optional() }),
    toolArguments({ type: z.literal('urlencoded'), fields: z.array(LINE).optional() }),
    toolArguments({
        type: z.literal('form'),
        fields: z
            .array(
                LINE.extend({
                    kind: z.enum(['text', 'file']).optional(),
                    contentType: z.string().optional(),
                    local: LOCAL,
                }).strict(),
            )
            .optional(),
    }),
    toolArguments({ type: z.literal('binary'), file: z.string().optional(), local: LOCAL }),
]) satisfies z.ZodType<{ type: RequestBodyType }>;

/** Every body an agent may send, in one line each. */
export const BODY_OUTLINE =
    '{type: "none"} | {type: "json", content: text or the JSON itself} | {type: "text"|"xml", content} | {type: "urlencoded", fields: lines} | {type: "form", fields: lines, each with kind?: "text"|"file" and contentType?: the type its part is sent as} | {type: "binary"}. A file field has no value and a binary body no file: you never choose or name one, the person does in the app; a file field or a binary body you read may hold local: {id}, which keeps that choice, so hand it back as it came. For a GraphQL operation use create_graphql_request.';

export const BODY = outlinedObject(BODY_OUTLINE, BODY_BY_TYPE);
