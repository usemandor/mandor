import { workspaceSchema } from '@mandor/schema';
import { z } from 'zod';

import { resultSchema } from '../result/result-schema.js';

export const workspaceListRequestSchema = z.object({}).strict();

const count = z.number().int().nonnegative();

/** How many things of each sort a workspace holds. */
const workspaceContentsSchema = z.object({
    collections: count,
    connections: count,
    docs: count,
    environments: count,
    models: count,
});

export type WorkspaceContents = z.infer<typeof workspaceContentsSchema>;

/**
 * A workspace as the list shows it: what the domain stores, how much it holds and when it was
 * last touched. The date is the date of the newest commit that reaches its folder and is null
 * while nothing has been committed there; the counts are null when its folders cannot be listed.
 */
export const listedWorkspaceSchema = workspaceSchema.extend({
    contents: workspaceContentsSchema.nullable(),
    modifiedAt: z.string().nullable(),
});

export type ListedWorkspace = z.infer<typeof listedWorkspaceSchema>;

export const workspaceListResultSchema = resultSchema(z.array(listedWorkspaceSchema));
