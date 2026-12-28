import { slugSchema } from '@mandor/schema';
import { z } from 'zod';

import { resultSchema } from '../result/result-schema.js';
import { changeIdSchema } from './change-id.js';
import { changeTitleSchema } from './change-title.js';

/** Where the next page starts; the window hands back what it was answered. */
const cursorSchema = z.object({ head: changeIdSchema, skip: z.number().int().min(0) }).strict();

export const changesListRequestSchema = z
    .object({
        /** The origin whose changes are asked for. */
        id: slugSchema,
        show: z.enum(['all', 'deleted', 'mine']),
        query: z.string().max(200),
        from: cursorSchema.optional(),
        limit: z.number().int().min(1).max(200),
    })
    .strict();

/** What a row of the history and the detail of a change both say. */
export const summaryShape = {
    id: changeIdSchema,
    title: changeTitleSchema,
    author: z.string(),
    at: z.string(),
    unsynced: z.boolean(),
    /** Made with the identity this machine signs with. */
    mine: z.boolean(),
};

const changeSummarySchema = z.object(summaryShape).strict();

const changeListSchema = z
    .object({
        changes: z.array(changeSummarySchema),
        next: cursorSchema.nullable(),
        /** Null for an origin that syncs with none. */
        pending: z.number().int().min(0).nullable(),
    })
    .strict();

export const changesListResultSchema = resultSchema(changeListSchema);

export type ChangesListRequest = z.infer<typeof changesListRequestSchema>;
export type ChangeSummary = z.infer<typeof changeSummarySchema>;
export type ChangeList = z.infer<typeof changeListSchema>;
