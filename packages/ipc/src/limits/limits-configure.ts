import { z } from 'zod';

import { limitValueSchema } from './limit-value.js';

/**
 * The limits main holds to, as the person chose them in the settings: what an import takes, the
 * largest GraphQL schema, how far a search goes and how large a file of a change is compared.
 * The settings live in the window, so it hands them over when it is up and at each change. Sizes
 * are in mebibytes, the wait in seconds.
 */
export const limitsConfigureRequestSchema = z
    .object({
        importFileMb: limitValueSchema('limits.importFileMb'),
        importBatchMb: limitValueSchema('limits.importBatchMb'),
        importReadSeconds: limitValueSchema('limits.importReadSeconds'),
        schemaMb: limitValueSchema('limits.schemaMb'),
        searchFileMb: limitValueSchema('limits.searchFileMb'),
        searchResults: limitValueSchema('limits.searchResults'),
        compareMb: limitValueSchema('limits.compareMb'),
    })
    .strict();

export type LimitsConfigureRequest = z.infer<typeof limitsConfigureRequestSchema>;
