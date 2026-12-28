import { z } from 'zod';

import { isModelName, modelNameOfFile } from './model-name.js';

/** The border check: a model name ends up in a `join`, so it is checked where main receives it. */
export const modelNameSchema = z.string().refine(isModelName, { error: 'Not a model name' });

/** The file of a model, as the order of its level and a path of the tree write it. */
export const modelFileNameSchema = z
    .string()
    .refine((file) => modelNameOfFile(file) !== undefined, { error: 'Not a model file name' });
