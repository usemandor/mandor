import { collectionParentSchema, modelNameSchema, slugSchema } from '@mandor/schema';
import { z } from 'zod';

import { resultSchema } from '../result/result-schema.js';

/** One more model, under the name given: a name somebody has is refused. */
export const modelCreateRequestSchema = z.object({
    workspaceId: slugSchema,
    name: modelNameSchema,
    /** The folder it is made in; absent or empty is the top. */
    folder: collectionParentSchema.optional(),
    description: z.string().optional(),
    schema: z.string().optional(),
});

export type ModelCreateRequest = z.infer<typeof modelCreateRequestSchema>;

export const modelCreateResultSchema = resultSchema(modelNameSchema);
