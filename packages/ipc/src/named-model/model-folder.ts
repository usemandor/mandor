import {
    collectionParentSchema,
    collectionPathSchema,
    entityNameSchema,
    slugSchema,
} from '@mandor/schema';
import { z } from 'zod';

/** An empty folder of models under `parent`, filed under the id the window drew for it. */
export const modelFolderCreateRequestSchema = z.object({
    workspaceId: slugSchema,
    parent: collectionParentSchema,
    id: slugSchema,
    name: entityNameSchema,
});

export type ModelFolderCreateRequest = z.infer<typeof modelFolderCreateRequestSchema>;

/** A folder of models takes another name. Its path stays. */
export const modelFolderRenameRequestSchema = z.object({
    workspaceId: slugSchema,
    folder: collectionPathSchema,
    name: entityNameSchema,
});

export type ModelFolderRenameRequest = z.infer<typeof modelFolderRenameRequestSchema>;

/** A folder of models leaves the workspace with everything in it. */
export const modelFolderDeleteRequestSchema = z.object({
    workspaceId: slugSchema,
    folder: collectionPathSchema,
});

export type ModelFolderDeleteRequest = z.infer<typeof modelFolderDeleteRequestSchema>;
