import { z } from 'zod';

import { isModelName, MODEL_NAME, modelNameOfFile } from './model-name.js';

/**
 * The name of a model as a file says it: its letters are part of the published contract, and the
 * rest of what a file name may not be only the reader checks.
 */
export const modelNameSchema = z
    .string()
    .regex(MODEL_NAME)
    .refine(isModelName, { error: 'Not a model name' });

/** The file of a model, as the order of its level and a path of the tree write it. */
export const modelFileNameSchema = z
    .string()
    .refine((file) => modelNameOfFile(file) !== undefined, { error: 'Not a model file name' });
