import { z } from 'zod';

/**
 * A status as a server may send it: three digits. Some answer past the five hundreds (999 is in
 * use), and an answer refused for its number is an answer lost.
 */
export const httpStatusSchema = z.number().int().min(100).max(999);
