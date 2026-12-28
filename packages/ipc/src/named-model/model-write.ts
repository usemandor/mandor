import { modelNameSchema, slugSchema } from '@mandor/schema';
import { z } from 'zod';

/** What of a model changes; a key that is not there stays as it is. */
export const modelWriteRequestSchema = z.object({
    workspaceId: slugSchema,
    name: modelNameSchema,
    description: z.string().optional(),
    schema: z.string().optional(),
});

export type ModelWriteRequest = z.infer<typeof modelWriteRequestSchema>;
