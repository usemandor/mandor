import { entityNameSchema, grpcDefinitionEntrySchema, slugSchema } from '@mandor/schema';
import { z } from 'zod';

import { resultSchema } from '../result/result-schema.js';

export const grpcDefinitionListRequestSchema = z.object({ workspaceId: slugSchema });

export const grpcDefinitionListResultSchema = resultSchema(z.array(grpcDefinitionEntrySchema));

/**
 * Main asks the system for `.proto` files, or a folder of them, and keeps their texts. No path
 * crosses: the window names the workspace, and the definition to read again when it is one.
 */
export const grpcDefinitionAddRequestSchema = z.object({
    workspaceId: slugSchema,
    from: z.enum(['files', 'folder']),
    replaceId: slugSchema.optional(),
});

/** What the list shows of what was kept; `null` when nothing was chosen. */
export const grpcDefinitionAddResultSchema = resultSchema(grpcDefinitionEntrySchema.nullable());

export const grpcDefinitionRenameRequestSchema = z.object({
    workspaceId: slugSchema,
    id: slugSchema,
    name: entityNameSchema,
});

export const grpcDefinitionDeleteRequestSchema = z.object({
    workspaceId: slugSchema,
    id: slugSchema,
});

export type GrpcDefinitionListRequest = z.infer<typeof grpcDefinitionListRequestSchema>;
export type GrpcDefinitionAddRequest = z.infer<typeof grpcDefinitionAddRequestSchema>;
export type GrpcDefinitionRenameRequest = z.infer<typeof grpcDefinitionRenameRequestSchema>;
export type GrpcDefinitionDeleteRequest = z.infer<typeof grpcDefinitionDeleteRequestSchema>;
