import { collectionPathSchema, modelNameSchema, slugSchema } from '@mandor/schema';
import { z } from 'zod';

import { resultSchema } from '../result/result-schema.js';

const one = { workspaceId: slugSchema, name: modelNameSchema };

/** Every request at or under a collection or folder calls the response from now on. */
export const responseAddRequestSchema = z.object({ ...one, under: collectionPathSchema });

export type ResponseAddRequest = z.infer<typeof responseAddRequestSchema>;

const addedSchema = z.object({
    /** The requests that call it now and did not before. */
    paths: z.array(collectionPathSchema),
    /** How many already called it, and stay as they were. */
    had: z.number(),
});

export type ResponseAddAnswer = z.infer<typeof addedSchema>;

export const responseAddResultSchema = resultSchema(addedSchema);

/** The requests told stop calling the response: how an addition is taken back. */
export const responseRemoveRequestSchema = z.object({
    ...one,
    paths: z.array(collectionPathSchema).min(1),
});

export type ResponseRemoveRequest = z.infer<typeof responseRemoveRequestSchema>;
