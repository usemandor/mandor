import { collectionParentSchema, modelNameSchema, slugSchema } from '@mandor/schema';
import type { z } from 'zod';

import { resultSchema } from '../result/result-schema.js';
import { responseAnswerSchema } from './response-answer.js';

/** One more shared response, under the name given: a name somebody has is refused. */
export const responseCreateRequestSchema = responseAnswerSchema.partial().extend({
    workspaceId: slugSchema,
    name: modelNameSchema,
    /** The folder it is made in; absent or empty is the top. */
    folder: collectionParentSchema.optional(),
});

export type ResponseCreateRequest = z.infer<typeof responseCreateRequestSchema>;

export const responseCreateResultSchema = resultSchema(modelNameSchema);
