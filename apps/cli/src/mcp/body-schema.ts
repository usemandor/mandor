import type { RequestBodyType } from '@mandor/schema';
import { z } from 'zod';

import { LINE } from './line-schema.js';

/**
 * The body of a request as an agent sends it: each type takes its own fields and no other. Only
 * what it names is checked here; what each field may hold is checked with the whole request.
 */
export const BODY = z.discriminatedUnion('type', [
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
