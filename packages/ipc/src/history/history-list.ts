import { collectionPathSchema, historySummarySchema, slugSchema } from '@mandor/schema';
import { z } from 'zod';

import { resultSchema } from '../result/result-schema.js';

/** Where a part of the list ended: the name of the file of its oldest send. */
const cursorSchema = z.string().regex(/^\d{8}T\d{9}Z-[0-9a-f-]{36}\.json$/);

/**
 * The rows of the history of one workspace, newest first, or only those of one request when
 * `itemPath` is there. Rows carry no body. A long history comes in parts: `next` of one answer is
 * the `after` of the request for the older one.
 */
export const historyListRequestSchema = z
    .object({
        workspaceId: slugSchema,
        itemPath: collectionPathSchema.optional(),
        after: cursorSchema.optional(),
    })
    .strict();

export const historyListResultSchema = resultSchema(
    z.object({ entries: z.array(historySummarySchema), next: cursorSchema.optional() }).strict(),
);

export type HistoryListRequest = z.infer<typeof historyListRequestSchema>;
