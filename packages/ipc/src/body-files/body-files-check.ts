import { collectionPathSchema, slugSchema } from '@mandor/schema';
import { z } from 'zod';

import { resultSchema } from '../result/result-schema.js';
import { chosenFileSchema } from './body-files-pick.js';

/**
 * What this machine has of the files a request names: `ids` of its file fields, `paths` an older
 * workspace wrote in them.
 */
export const bodyFilesCheckRequestSchema = z
    .object({
        workspaceId: slugSchema,
        itemPath: collectionPathSchema.nullable(),
        ids: z.array(z.string().min(1)),
        paths: z.array(z.string().min(1)),
    })
    .strict();

/** The files chosen for those ids, and the ids and paths whose file is not where it was. */
export const bodyFilesCheckResultSchema = resultSchema(
    z.object({ chosen: z.array(chosenFileSchema), absent: z.array(z.string()) }).strict(),
);

export type BodyFilesCheckRequest = z.infer<typeof bodyFilesCheckRequestSchema>;
