import { collectionPathSchema, slugSchema } from '@mandor/schema';
import { z } from 'zod';

/** What names the leaves of a tree of a workspace, and what to call a path of it that is wrong. */
type Leaves = { leaf: z.ZodType<string>; error: string };

/**
 * Where a leaf or a folder of a tree of a workspace goes, a doc or a model. Its name or its id
 * travels with it.
 */
export function treeMoveRequestSchema({ leaf, error }: Leaves) {
    // A leaf or the id of a folder: how a level names what it holds.
    const keySchema = z.union([leaf, slugSchema]);

    // Folder ids, and the file of a leaf or the id of a folder at the end.
    const pathSchema = z.string().refine(
        (path) => {
            const parts = path.split('/');
            const folders = parts.slice(0, -1);

            return (
                folders.every((part) => slugSchema.safeParse(part).success) &&
                keySchema.safeParse(parts.at(-1)).success
            );
        },
        { error },
    );

    return z.object({
        workspaceId: slugSchema,
        from: pathSchema,
        /** The folder it lands in; empty is the top. */
        parent: z.union([z.literal(''), collectionPathSchema]),
        /** The sibling it lands above where it arrives. `null` sends it to the end of the order. */
        before: keySchema.nullable(),
    });
}
