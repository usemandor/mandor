import { collectionPathSchema, docNameSchema, slugSchema } from '@mandor/schema';
import { z } from 'zod';

/** A doc file or the id of a folder: how a level of the docs names what it holds. */
const keySchema = z.union([docNameSchema, slugSchema]);

/** The path of a doc or a folder of docs: folder ids, and the file name of a doc at the end. */
const docPathSchema = z.string().refine(
    (path) => {
        const parts = path.split('/');
        const folders = parts.slice(0, -1);

        return (
            folders.every((part) => slugSchema.safeParse(part).success) &&
            keySchema.safeParse(parts.at(-1)).success
        );
    },
    { error: 'A doc path is folder ids, then an id or a doc file name' },
);

/** Where a doc or a folder of docs goes. Its name or its id travels with it. */
export const docMoveRequestSchema = z.object({
    workspaceId: slugSchema,
    from: docPathSchema,
    /** The folder it lands in; empty is the top. */
    parent: z.union([z.literal(''), collectionPathSchema]),
    /** The sibling it lands above where it arrives. `null` sends it to the end of the order. */
    before: keySchema.nullable(),
});

export type DocMoveRequest = z.infer<typeof docMoveRequestSchema>;
