import { z } from 'zod';

/**
 * Main pushes this while it writes. `documents`: in order, by their name; null is one the format
 * gives no name of its own, which the window names in its language.
 */
export const exportProgressPushSchema = z
    .object({
        documents: z.array(
            z
                .object({
                    name: z.string().nullable(),
                    state: z.enum(['waiting', 'running', 'done']),
                })
                .strict(),
        ),
    })
    .strict();

export type ExportProgress = z.infer<typeof exportProgressPushSchema>;
