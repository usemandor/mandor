import { z } from 'zod';

/** The id git gives a change, whole: it reaches git as an argument, and nothing else may. */
export const changeIdSchema = z.string().regex(/^[0-9a-f]{40}(?:[0-9a-f]{24})?$/u);
