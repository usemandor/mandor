import { modelNameSchema, slugSchema } from '@mandor/schema';
import { z } from 'zod';

import { resultSchema } from '../result/result-schema.js';
import { responseAnswerSchema } from './response-answer.js';

export const responseReadRequestSchema = z.object({
    workspaceId: slugSchema,
    name: modelNameSchema,
});

export type ResponseReadRequest = z.infer<typeof responseReadRequestSchema>;

const readSchema = responseAnswerSchema.extend({
    name: modelNameSchema,
    /** The folder that holds it, by the ids of its path; empty is the top. */
    folder: z.string(),
});

export type ResponseRead = z.infer<typeof readSchema>;

export const responseReadResultSchema = resultSchema(readSchema);
