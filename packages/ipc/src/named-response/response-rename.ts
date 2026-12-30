import { modelNameSchema, slugSchema } from '@mandor/schema';
import { z } from 'zod';

import { resultSchema } from '../result/result-schema.js';

/** A shared response takes another name, and every request that calls it calls it by it. */
export const responseRenameRequestSchema = z.object({
    workspaceId: slugSchema,
    name: modelNameSchema,
    to: modelNameSchema,
});

export type ResponseRenameRequest = z.infer<typeof responseRenameRequestSchema>;

/** How many calls were rewritten. */
export const responseRenameResultSchema = resultSchema(z.object({ renamed: z.number() }));
