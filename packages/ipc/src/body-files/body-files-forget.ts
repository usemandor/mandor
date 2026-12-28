import { collectionPathSchema, slugSchema } from '@mandor/schema';
import { z } from 'zod';

import { resultSchema } from '../result/result-schema.js';

/** Takes out the file chosen on this machine for a field of a request. */
export const bodyFilesForgetRequestSchema = z
    .object({
        workspaceId: slugSchema,
        itemPath: collectionPathSchema.nullable(),
        id: z.string().min(1),
    })
    .strict();

export const bodyFilesForgetResultSchema = resultSchema(z.object({}).strict());

export type BodyFilesForgetRequest = z.infer<typeof bodyFilesForgetRequestSchema>;
