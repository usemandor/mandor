import { z } from 'zod';

import { limitValueSchema } from '../limits/limit-value.js';

/**
 * How much of the past the history keeps, as the person chose it in the settings: how many sends
 * per workspace, for how many days and how much their stored bodies may weigh, in mebibytes. The
 * settings live in the window and main prunes after each send on its own, so the window hands the
 * choice over when it is up and at each change.
 */
export const historyConfigureRequestSchema = z
    .object({
        maxEntries: z.number().int().positive(),
        maxAgeDays: z.number().int().positive(),
        maxBodyMb: limitValueSchema('history.maxBodyMb'),
    })
    .strict();

export type HistoryConfigureRequest = z.infer<typeof historyConfigureRequestSchema>;
