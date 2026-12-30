import { changedEntitySchema, modelNameSchema, slugSchema } from '@mandor/schema';
import { z } from 'zod';

import { resultSchema } from '../result/result-schema.js';

/** Several names are asked at once: the workspace is read once for all of them. */
export const modelUsesRequestSchema = z.object({
    workspaceId: slugSchema,
    names: z.array(modelNameSchema).min(1),
});

export type ModelUsesRequest = z.infer<typeof modelUsesRequestSchema>;

/**
 * A place a model is used: the thing of the workspace, by its name, and where inside it. A rename
 * rewrites the calls of a schema and leaves those of a script as they are.
 */
export const modelUseSchema = z.object({
    entity: changedEntitySchema,
    name: z.string(),
    at: z.array(z.string()),
    rewritten: z.boolean(),
});

export type ModelUsed = z.infer<typeof modelUseSchema>;

export const modelUsesResultSchema = resultSchema(z.array(modelUseSchema));
