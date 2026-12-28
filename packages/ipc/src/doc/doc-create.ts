import {
    collectionParentSchema,
    docNameSchema,
    entityNameSchema,
    slugSchema,
} from '@mandor/schema';
import { z } from 'zod';

import { resultSchema } from '../result/result-schema.js';

/**
 * One more markdown file of the workspace, with the title the person typed. No text travels: a doc
 * is born with nothing in it and the editor is what fills it.
 */
export const docCreateRequestSchema = z.object({
    workspaceId: slugSchema,
    title: entityNameSchema,
    /**
     * The file name drawn by a window that painted the doc before asking. Main draws one when
     * there is none, and refuses one already taken.
     */
    name: docNameSchema.optional(),
    /** The folder it is made in; absent or empty is the top. */
    folder: collectionParentSchema.optional(),
});

export type DocCreateRequest = z.infer<typeof docCreateRequestSchema>;

/** The file name of the doc, which is how the window opens it. */
export const docCreateResultSchema = resultSchema(docNameSchema);
