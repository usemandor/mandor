import { slugSchema } from '@mandor/schema';
import { z } from 'zod';

import { pinAreaSchema, pinKeySchema } from './pins-schema.js';

/** Pins one line, or lets go of it. */
export const pinSetRequestSchema = z
    .object({
        workspaceId: slugSchema,
        area: pinAreaSchema,
        key: pinKeySchema,
        pinned: z.boolean(),
    })
    .strict();

export type PinSetRequest = z.infer<typeof pinSetRequestSchema>;
