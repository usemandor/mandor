import { modelNameSchema, slugSchema } from '@mandor/schema';
import { z } from 'zod';

import { resultSchema } from '../result/result-schema.js';

export const modelReadRequestSchema = z.object({
    workspaceId: slugSchema,
    name: modelNameSchema,
});

export type ModelReadRequest = z.infer<typeof modelReadRequestSchema>;

const modelSchema = z.object({
    name: modelNameSchema,
    /** The folder that holds it, by the ids of its path; empty is the top. */
    folder: z.string(),
    description: z.string().optional(),
    schema: z.string(),
});

export type ModelRead = z.infer<typeof modelSchema>;

export const modelReadResultSchema = resultSchema(modelSchema);
