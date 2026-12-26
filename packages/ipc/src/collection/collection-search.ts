import { resourceUriSchema, slugSchema, type ResourceUri } from '@mandor/schema';
import { z } from 'zod';

import { errorCodeSchema } from '../result/error-code.js';

export const collectionSearchRequestSchema = z.object({
    workspaceId: slugSchema,
    query: z.string().min(2).max(200),
});

export type CollectionSearchRequest = z.infer<typeof collectionSearchRequestSchema>;

export type CollectionSearchHit = {
    line: number;
    resource: ResourceUri;
    source: 'doc' | 'folder' | 'item';
};

/**
 * What one search of the files found, and what it left out: whether it stopped at the most lines
 * it lists, and how many files were too heavy to look into.
 */
export type CollectionSearchFound = {
    hits: CollectionSearchHit[];
    skipped: number;
    truncated: boolean;
};

const collectionSearchHitSchema: z.ZodType<CollectionSearchHit> = z.object({
    line: z.number().int().positive(),
    resource: resourceUriSchema,
    source: z.enum(['doc', 'folder', 'item']),
});

export const collectionSearchResultSchema = z.discriminatedUnion('ok', [
    z.object({
        ok: z.literal(true),
        value: z.object({
            hits: z.array(collectionSearchHitSchema),
            skipped: z.number().int().nonnegative(),
            truncated: z.boolean(),
        }),
    }),
    z.object({
        ok: z.literal(false),
        error: z.object({ code: errorCodeSchema, message: z.string() }),
    }),
]);
