import { z } from 'zod';

/** Main pushes this while it writes. `documents`: in order, by their name. */
export const exportProgressPushSchema = z
    .object({
        documents: z.array(
            z.object({ name: z.string(), state: z.enum(['waiting', 'running', 'done']) }).strict(),
        ),
    })
    .strict();

export type ExportProgress = z.infer<typeof exportProgressPushSchema>;
