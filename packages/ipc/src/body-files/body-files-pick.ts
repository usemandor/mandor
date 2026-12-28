import { collectionPathSchema, slugSchema } from '@mandor/schema';
import { z } from 'zod';

import { resultSchema } from '../result/result-schema.js';

/**
 * Asks the dialog of the system for files of this machine, for one request. `itemPath` is that
 * request, `null` while it is saved nowhere: only it may send what is chosen. `id` is the field
 * the first one is for; the others, and a field with none, get a new id.
 */
export const bodyFilesPickRequestSchema = z
    .object({
        workspaceId: slugSchema,
        itemPath: collectionPathSchema.nullable(),
        multiple: z.boolean(),
        id: z.string().min(1).optional(),
    })
    .strict();

/** A file chosen on this machine for a field: the id of the field and the name of the file. */
export const chosenFileSchema = z.object({ id: z.string(), name: z.string() }).strict();

/** The files chosen, each by its id and name and never by where it is; none if it was closed. */
export const bodyFilesPickResultSchema = resultSchema(
    z.object({ files: z.array(chosenFileSchema) }).strict(),
);

export type ChosenFile = z.infer<typeof chosenFileSchema>;
export type BodyFilesPickRequest = z.infer<typeof bodyFilesPickRequestSchema>;
