import { slugSchema } from '@mandor/schema';
import { z } from 'zod';

/** Pushed after the limits of the history took sends out of a workspace with none being made. */
export const historyPrunedPushSchema = z
    .object({ workspaceId: slugSchema, removed: z.array(z.uuid()) })
    .strict();

export type HistoryPrunedPush = z.infer<typeof historyPrunedPushSchema>;
