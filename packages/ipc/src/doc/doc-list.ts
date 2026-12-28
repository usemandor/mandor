import { docNodeSchema, slugSchema } from '@mandor/schema';
import { z } from 'zod';

import { resultSchema } from '../result/result-schema.js';

export const docListRequestSchema = z.object({
    workspaceId: slugSchema,
});

export type DocListRequest = z.infer<typeof docListRequestSchema>;

/** The docs of the workspace with their folders, each level in the order it reads. */
export const docListResultSchema = resultSchema(z.array(docNodeSchema));
