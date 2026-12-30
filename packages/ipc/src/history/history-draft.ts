import { sendableItemSchema, type SendableItem } from '@mandor/schema';
import { z } from 'zod';

import { resultSchema } from '../result/result-schema.js';

/**
 * A send of the history as a request nobody saved yet: its secrets written as the names of their
 * variables, and the files it sent, which do not travel. A body that was a file is an empty name.
 */
export type HistoryDraft = { item: SendableItem; files: string[] };

const historyDraftSchema: z.ZodType<HistoryDraft> = z
    .object({ item: sendableItemSchema, files: z.array(z.string()) })
    .strict();

export const historyDraftResultSchema = resultSchema(historyDraftSchema);
