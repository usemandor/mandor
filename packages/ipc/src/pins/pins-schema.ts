import { docNameSchema, slugSchema } from '@mandor/schema';
import { z } from 'zod';

/** A doc is told by its file name, and everything else by the id of its folder. */
export const pinKeySchema = z.union([slugSchema, docNameSchema]);

/**
 * What one person keeps on top of the lateral of a workspace, on this machine only: the ids of
 * the collections of the first level, and the doc folders and docs. By id, so a rename or a move
 * loses nothing.
 */
export const pinsSchema = z.object({
    collections: z.array(slugSchema),
    docs: z.array(pinKeySchema),
});

/** Which of the lists of the lateral a pin is in. */
export const pinAreaSchema = z.enum(['collections', 'docs']);

export type Pins = z.infer<typeof pinsSchema>;
export type PinArea = z.infer<typeof pinAreaSchema>;
