import { z } from 'zod';

import { responseNameOfFile } from './response-name.js';

/** The file of a shared response, as the order of its level and a path of the tree write it. */
export const responseFileNameSchema = z
    .string()
    .refine((file) => responseNameOfFile(file) !== undefined, {
        error: 'Not a response file name',
    });
