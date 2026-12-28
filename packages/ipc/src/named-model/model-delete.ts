import { collectionParentSchema, modelNameSchema, slugSchema } from '@mandor/schema';
import { z } from 'zod';

/** One model to remove. What calls it is left as it was, and is told it is missing. */
export const modelDeleteRequestSchema = z.object({
    workspaceId: slugSchema,
    name: modelNameSchema,
    /** Told for a file that repeats the name of another: the folder it is in, empty for the top. */
    folder: collectionParentSchema.optional(),
});

export type ModelDeleteRequest = z.infer<typeof modelDeleteRequestSchema>;
