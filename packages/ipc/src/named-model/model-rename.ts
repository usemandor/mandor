import { modelNameSchema, slugSchema } from '@mandor/schema';
import { z } from 'zod';

import { resultSchema } from '../result/result-schema.js';
import { modelUseSchema } from './model-uses.js';

/** A model takes another name, and every schema of the workspace calls it by it. */
export const modelRenameRequestSchema = z.object({
    workspaceId: slugSchema,
    name: modelNameSchema,
    to: modelNameSchema,
});

export type ModelRenameRequest = z.infer<typeof modelRenameRequestSchema>;

/** How many uses were rewritten, and the scripts that still write the old name. */
const renamedSchema = z.object({ renamed: z.number(), review: z.array(modelUseSchema) });

export type ModelRenameAnswer = z.infer<typeof renamedSchema>;

export const modelRenameResultSchema = resultSchema(renamedSchema);
