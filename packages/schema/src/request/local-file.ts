import { z } from 'zod';

/**
 * The file of a field as a request keeps it: only an id. Which file it is, and where, each person
 * chooses on their machine, and neither travels with the request.
 */
export type LocalFile = { id: string };

export const localFileSchema = z.object({
    id: z.string().min(1),
}) satisfies z.ZodType<LocalFile>;
