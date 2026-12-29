import { modelNameSchema, slugSchema } from '@mandor/schema';
import { z } from 'zod';

export const responseUsesRequestSchema = z.object({
    workspaceId: slugSchema,
    name: modelNameSchema,
});

export type ResponseUsesRequest = z.infer<typeof responseUsesRequestSchema>;
