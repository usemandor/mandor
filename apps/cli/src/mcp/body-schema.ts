import type { RequestBodyType } from '@mandor/schema';
import { z } from 'zod';

import { LINE } from './line-schema.js';
import { outlinedObject } from './outlined.js';

/**
 * The body of a request as an agent sends it: each type takes its own fields and no other. Only
 * what it names is checked here; what each field may hold is checked with the whole request.
 */
const BODY_BY_TYPE = z.discriminatedUnion('type', [
    z.strictObject({ type: z.literal('none') }),
    z.strictObject({ type: z.enum(['json', 'text', 'xml']), content: z.string().optional() }),
    z.strictObject({ type: z.literal('urlencoded'), fields: z.array(LINE).optional() }),
    z.strictObject({
        type: z.literal('form'),
        fields: z
            .array(LINE.extend({ kind: z.enum(['text', 'file']).optional() }).strict())
            .optional(),
    }),
    z.strictObject({ type: z.literal('binary'), file: z.string().optional() }),
]) satisfies z.ZodType<{ type: RequestBodyType }>;

/** Every body an agent may send, in one line each. */
export const BODY_OUTLINE =
    '{type: "none"} | {type: "json"|"text"|"xml", content} | {type: "urlencoded", fields: lines} | {type: "form", fields: lines, each with kind?: "text"|"file"} | {type: "binary", file: a path in the repo}. For a GraphQL operation use create_graphql_request.';

export const BODY = outlinedObject(BODY_OUTLINE, BODY_BY_TYPE);
