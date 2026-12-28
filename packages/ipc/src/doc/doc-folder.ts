import {
    collectionParentSchema,
    collectionPathSchema,
    entityNameSchema,
    slugSchema,
} from '@mandor/schema';
import { z } from 'zod';

/** An empty folder of docs under `parent`, filed under the id the window drew for it. */
export const docFolderCreateRequestSchema = z.object({
    workspaceId: slugSchema,
    parent: collectionParentSchema,
    id: slugSchema,
    name: entityNameSchema,
});

export type DocFolderCreateRequest = z.infer<typeof docFolderCreateRequestSchema>;

/** A folder of docs takes another name. Its path stays. */
export const docFolderRenameRequestSchema = z.object({
    workspaceId: slugSchema,
    folder: collectionPathSchema,
    name: entityNameSchema,
});

export type DocFolderRenameRequest = z.infer<typeof docFolderRenameRequestSchema>;

/** A folder of docs leaves the workspace with everything in it. */
export const docFolderDeleteRequestSchema = z.object({
    workspaceId: slugSchema,
    folder: collectionPathSchema,
});

export type DocFolderDeleteRequest = z.infer<typeof docFolderDeleteRequestSchema>;
