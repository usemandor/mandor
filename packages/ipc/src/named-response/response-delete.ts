import { collectionParentSchema, modelNameSchema, slugSchema } from '@mandor/schema';
import { z } from 'zod';

/** One shared response to remove. What calls it is left as it was, and is told it is missing. */
export const responseDeleteRequestSchema = z.object({
    workspaceId: slugSchema,
    name: modelNameSchema,
    /** Told for a file that repeats the name of another: the folder it is in, empty for the top. */
    folder: collectionParentSchema.optional(),
});

export type ResponseDeleteRequest = z.infer<typeof responseDeleteRequestSchema>;
