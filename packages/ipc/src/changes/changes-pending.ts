import { slugSchema } from '@mandor/schema';
import { z } from 'zod';

import { resultSchema } from '../result/result-schema.js';

export const changesPendingRequestSchema = z.object({ id: slugSchema }).strict();

/**
 * What emptying or removing an origin takes with it: its workspaces, and how many changes have
 * not been synced, null for one that syncs with none.
 */
const changesPendingSchema = z
    .object({
        pending: z.number().int().min(0).nullable(),
        workspaces: z.number().int().min(0),
    })
    .strict();

export const changesPendingResultSchema = resultSchema(changesPendingSchema);

export type ChangesPendingRequest = z.infer<typeof changesPendingRequestSchema>;
export type ChangesPending = z.infer<typeof changesPendingSchema>;
