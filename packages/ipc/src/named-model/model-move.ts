import { modelFileNameSchema } from '@mandor/schema';
import type { z } from 'zod';

import { treeMoveRequestSchema } from '../tree/tree-move.js';

/** Where a model or a folder of models goes. */
export const modelMoveRequestSchema = treeMoveRequestSchema({
    leaf: modelFileNameSchema,
    error: 'A model path is folder ids, then an id or a model file name',
});

export type ModelMoveRequest = z.infer<typeof modelMoveRequestSchema>;
