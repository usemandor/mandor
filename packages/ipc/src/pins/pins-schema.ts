import { docNameSchema, modelFileNameSchema, slugSchema } from '@mandor/schema';
import { z } from 'zod';

/** A doc and a model are told by their file name, everything else by the id of its folder. */
export const pinKeySchema = z.union([slugSchema, docNameSchema, modelFileNameSchema]);

/**
 * What one person keeps on top of the lateral of a workspace, on this machine only: the ids of
 * the collections of the first level, the doc folders and docs, and the model folders and models.
 * By id, so a rename or a move loses nothing; the pin of a model follows the rename of its file.
 */
export const pinsSchema = z.object({
    collections: z.array(slugSchema),
    docs: z.array(z.union([slugSchema, docNameSchema])),
    models: z.array(z.union([slugSchema, modelFileNameSchema])),
});

/** Which of the lists of the lateral a pin is in. */
export const pinAreaSchema = z.enum(['collections', 'docs', 'models']);

export type Pins = z.infer<typeof pinsSchema>;
export type PinArea = z.infer<typeof pinAreaSchema>;
