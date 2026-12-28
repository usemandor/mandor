import { modelNameSchema, slugSchema } from '@mandor/schema';
import { z } from 'zod';

import { resultSchema } from '../result/result-schema.js';

export const modelSchemasRequestSchema = z.object({
    workspaceId: slugSchema,
});

export type ModelSchemasRequest = z.infer<typeof modelSchemasRequestSchema>;

const namedSchema = z.object({ name: modelNameSchema, schema: z.string() });

export type ModelSchema = z.infer<typeof namedSchema>;

/**
 * The schema of every model of a workspace, so the window resolves a `$ref` without asking one by
 * one. One that cannot be read comes with an empty schema.
 */
export const modelSchemasResultSchema = resultSchema(z.array(namedSchema));
