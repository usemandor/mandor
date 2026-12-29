import { modelFileNameSchema, responseFileNameSchema } from '@mandor/schema';
import { z } from 'zod';

import { treeMoveRequestSchema } from '../tree/tree-move.js';

/** Where a model or a folder of models goes. */
export const modelMoveRequestSchema = treeMoveRequestSchema({
    // The shared responses are filed with the models, and move as they do.
    leaf: z.union([modelFileNameSchema, responseFileNameSchema]),
    error: 'A model path is folder ids, then an id or a model file name',
});

export type ModelMoveRequest = z.infer<typeof modelMoveRequestSchema>;
