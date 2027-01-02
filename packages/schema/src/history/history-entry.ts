import type { z } from 'zod';

import type {
    historyEntrySchema,
    historyGraphqlSchema,
    historyGrpcSchema,
} from './history-entry-schema.js';

/**
 * One send in the history of a workspace. `id` is the `sendId` of the window, `sentAt` is ISO
 * 8601 in UTC with milliseconds, `itemPath` is the collection path of the request, or null for one saved nowhere, and `request.url`
 * is the resolved one, query included.
 */
export type HistoryEntry = z.infer<typeof historyEntrySchema>;

/** What a send of GraphQL adds to its entry: the operation it ran, when it had a name. */
export type HistoryGraphql = z.infer<typeof historyGraphqlSchema>;

/** What a send of gRPC adds to its entry: the method it called, and by which definition. */
export type HistoryGrpc = z.infer<typeof historyGrpcSchema>;
