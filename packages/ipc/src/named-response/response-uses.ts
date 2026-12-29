import { modelNameSchema, slugSchema } from '@mandor/schema';
import { z } from 'zod';

/** Several names are asked at once: the requests are read once for all of them. */
export const responseUsesRequestSchema = z.object({
    workspaceId: slugSchema,
    names: z.array(modelNameSchema).min(1),
});

export type ResponseUsesRequest = z.infer<typeof responseUsesRequestSchema>;
