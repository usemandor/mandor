import { entityNameSchema, environmentSchema, slugSchema } from '@mandor/schema';
import { z } from 'zod';

import { resultSchema } from '../result/result-schema.js';

export const environmentCreateRequestSchema = z.object({
    workspaceId: slugSchema,
    name: entityNameSchema,
    /** Drawn by a window that painted it before asking; main draws one when there is none. */
    id: slugSchema.optional(),
});
export const environmentCreateResultSchema = resultSchema(environmentSchema);

export type EnvironmentCreateRequest = z.infer<typeof environmentCreateRequestSchema>;
