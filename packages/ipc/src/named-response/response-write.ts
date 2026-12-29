import { modelNameSchema, slugSchema } from '@mandor/schema';
import type { z } from 'zod';

import { responseAnswerSchema } from './response-answer.js';

/** What of a shared response changes; a key that is not there stays as it is. */
export const responseWriteRequestSchema = responseAnswerSchema.partial().extend({
    workspaceId: slugSchema,
    name: modelNameSchema,
});

export type ResponseWriteRequest = z.infer<typeof responseWriteRequestSchema>;
