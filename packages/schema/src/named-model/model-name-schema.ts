import { z } from 'zod';

import { isModelName, MODEL_NAME } from './model-name.js';

/**
 * The name of a model as a file says it: its letters are part of the published contract, and the
 * rest of what a file name may not be only the reader checks.
 */
export const modelNameSchema = z
    .string()
    .regex(MODEL_NAME)
    .refine(isModelName, { error: 'Not a model name' });
