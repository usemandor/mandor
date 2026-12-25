import { collectionNodeSchema, slugSchema } from '@mandor/schema';
import { z } from 'zod';

import { resultSchema } from '../result/result-schema.js';

/** The whole tree of one workspace: structure, names and order, and not one item body. */
export const collectionTreeRequestSchema = z.object({
    workspaceId: slugSchema,
});

export type CollectionTreeRequest = z.infer<typeof collectionTreeRequestSchema>;

export const collectionTreeResultSchema = resultSchema(z.array(collectionNodeSchema));

/** Some collections of one workspace, which is all a change inside them needs read again. */
export const collectionPartRequestSchema = z.object({
    workspaceId: slugSchema,
    collections: z.array(slugSchema),
});

export type CollectionPartRequest = z.infer<typeof collectionPartRequestSchema>;

/** `standing` names every collection there is, in order: what arrived, what left and what moved. */
const collectionPartSchema = z.object({
    standing: z.array(slugSchema),
    nodes: z.array(collectionNodeSchema),
});

export type CollectionPart = z.infer<typeof collectionPartSchema>;

export const collectionPartResultSchema = resultSchema(collectionPartSchema);
