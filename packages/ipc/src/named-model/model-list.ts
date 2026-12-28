import { modelNodeSchema, slugSchema } from '@mandor/schema';
import { z } from 'zod';

import { resultSchema } from '../result/result-schema.js';

export const modelListRequestSchema = z.object({
    workspaceId: slugSchema,
});

export type ModelListRequest = z.infer<typeof modelListRequestSchema>;

/** The models of the workspace with their folders, each level in the order it reads. */
export const modelListResultSchema = resultSchema(z.array(modelNodeSchema));
