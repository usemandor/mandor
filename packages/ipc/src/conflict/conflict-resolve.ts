import { z } from 'zod';

import { conflictPickSchema } from './conflict-reading.js';

/**
 * A clash is resolved with a side for each thing it asks, keyed by the id of each, and in `seen`
 * the stamp it had when it was picked. The window sends which side, never a text: the file is
 * written from the texts main holds.
 */
export const conflictResolveRequestSchema = z
    .object({
        id: z.string().min(1),
        picks: z.record(z.string(), conflictPickSchema),
        seen: z.record(z.string(), z.string()),
    })
    .strict();

export type ConflictResolveRequest = z.infer<typeof conflictResolveRequestSchema>;
