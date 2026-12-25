import { collectionNodeSchema, slugSchema } from '@mandor/schema';
import { z } from 'zod';

import { resultSchema } from '../result/result-schema.js';

/** The whole tree of one workspace: structure, names and order, and not one item body. */
export const collectionTreeRequestSchema = z.object({
    workspaceId: slugSchema,
});

export type CollectionTreeRequest = z.infer<typeof collectionTreeRequestSchema>;

export const collectionTreeResultSchema = resultSchema(z.array(collectionNodeSchema));

/** The tree of one workspace for a window that has some of its collections and keeps them. */
export const collectionPartRequestSchema = z.object({
    workspaceId: slugSchema,
    kept: z.array(slugSchema),
});

export type CollectionPartRequest = z.infer<typeof collectionPartRequestSchema>;

/** The ones it does not keep in `nodes`, and in `standing` the name of every one, in order. */
const collectionPartSchema = z.object({
    standing: z.array(slugSchema),
    nodes: z.array(collectionNodeSchema),
});

export type CollectionPart = z.infer<typeof collectionPartSchema>;

export const collectionPartResultSchema = resultSchema(collectionPartSchema);
