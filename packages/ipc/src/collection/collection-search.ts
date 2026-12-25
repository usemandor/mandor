import { resourceUriSchema, slugSchema, type ResourceUri } from '@mandor/schema';
import { z } from 'zod';

import { resultSchema } from '../result/result-schema.js';

export const collectionSearchRequestSchema = z.object({
    workspaceId: slugSchema,
    query: z.string().min(2),
});

export type CollectionSearchRequest = z.infer<typeof collectionSearchRequestSchema>;

export type CollectionSearchHit = {
    line: number;
    resource: ResourceUri;
    source: 'doc' | 'folder' | 'item';
};

const collectionSearchHitSchema: z.ZodType<CollectionSearchHit> = z.object({
    line: z.number().int().positive(),
    resource: resourceUriSchema,
    source: z.enum(['doc', 'folder', 'item']),
});

export const collectionSearchResultSchema = resultSchema(z.array(collectionSearchHitSchema));
