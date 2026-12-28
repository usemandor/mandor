import { z } from 'zod';

/** The file that keeps the order of the top level of the docs. */
export const DOCS_ORDER_FILE = 'docs.yaml';

/**
 * What a level of the docs says of itself: the order of what hangs from it, by file name for a
 * doc and by id for a folder, and the name of the folder. The top level has no name.
 */
export const docLevelSchema = z.object({
    name: z.string().optional(),
    order: z.array(z.string()).default([]),
});

export type DocLevel = z.infer<typeof docLevelSchema>;

export function parseDocLevel(input: unknown): DocLevel {
    return docLevelSchema.parse(input ?? {});
}
