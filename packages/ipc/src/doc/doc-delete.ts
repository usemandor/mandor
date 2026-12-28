import { collectionParentSchema, docNameSchema, slugSchema } from '@mandor/schema';
import { z } from 'zod';

/** One markdown file of the workspace to remove, addressed by its name on disk. */
export const docDeleteRequestSchema = z.object({
    workspaceId: slugSchema,
    name: docNameSchema,
    /** Told for a file that repeats the name of another: the folder it is in, empty for the top. */
    folder: collectionParentSchema.optional(),
});

export type DocDeleteRequest = z.infer<typeof docDeleteRequestSchema>;
