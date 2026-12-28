import { modelNameSchema, slugSchema } from '@mandor/schema';
import { z } from 'zod';

/** Which model goes back to its last commit; the answer is what it says then. */
export const modelRevertRequestSchema = z.object({
    workspaceId: slugSchema,
    name: modelNameSchema,
});

export type ModelRevertRequest = z.infer<typeof modelRevertRequestSchema>;
