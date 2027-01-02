import { z } from 'zod';

/**
 * A status as a server may send it. HTTP writes three digits, some past the five hundreds (999 is
 * in use), and an answer refused for its number is an answer lost. Below a hundred it is the code
 * of a gRPC answer, `0` for OK: the two ranges never meet.
 */
export const httpStatusSchema = z.number().int().min(0).max(999);
