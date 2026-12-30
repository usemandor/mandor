import { docNameSchema } from '@mandor/schema';
import type { z } from 'zod';

import { treeMoveRequestSchema } from '../tree/tree-move.js';

/** Where a doc or a folder of docs goes. */
export const docMoveRequestSchema = treeMoveRequestSchema({
    leaf: docNameSchema,
    error: 'A doc path is folder ids, then an id or a doc file name',
});

export type DocMoveRequest = z.infer<typeof docMoveRequestSchema>;
