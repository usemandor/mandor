import { slugSchema } from '@mandor/schema';
import { z } from 'zod';

import { resultSchema } from '../result/result-schema.js';
import { changeIdSchema } from './change-id.js';
import { changedThingSchema } from './change-title.js';
import { summaryShape } from './changes-list.js';

export const changeReadRequestSchema = z
    .object({ id: slugSchema, change: changeIdSchema })
    .strict();

/** One thing a change did. It is asked about by its place in the list, never by where it is. */
const changeFileSchema = z
    .object({
        workspace: z.string(),
        collection: z.string(),
        kind: changedThingSchema,
        mark: z.enum(['added', 'modified', 'deleted', 'moved']),
        name: z.string(),
        /** Of a request. */
        method: z.string().optional(),
        added: z.number().int().min(0),
        removed: z.number().int().min(0),
    })
    .strict();

const changeDetailSchema = z
    .object({
        ...summaryShape,
        files: z.array(changeFileSchema),
        added: z.number().int().min(0),
        removed: z.number().int().min(0),
    })
    .strict();

export const changeReadResultSchema = resultSchema(changeDetailSchema);

export type ChangeReadRequest = z.infer<typeof changeReadRequestSchema>;
export type ChangeFile = z.infer<typeof changeFileSchema>;
export type ChangeDetail = z.infer<typeof changeDetailSchema>;
