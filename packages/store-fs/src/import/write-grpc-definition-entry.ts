import { grpcDefinitionSchema } from '@mandor/schema';

import { putGrpcDefinition } from '../grpc-definition/write-grpc-definition.js';
import type { WritableEntry } from './writable-entry.js';

/**
 * Writes one gRPC definition of the document on the id the plan chose, with the import that
 * claims it: one an earlier import wrote is edited inside its own file, so its comments survive.
 */
export async function writeGrpcDefinitionEntry(
    root: string,
    workspaceId: string,
    entry: WritableEntry,
): Promise<void> {
    const definition = grpcDefinitionSchema.parse({ id: entry.route, ...entry.resource.fields });

    await putGrpcDefinition(root, workspaceId, { ...definition, origin: entry.resource.origin });
}
