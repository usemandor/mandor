import { rm } from 'node:fs/promises';

import { isMissing } from '../disk/is-missing.js';
import { GrpcDefinitionMissingError } from './grpc-definition-missing-error.js';
import { grpcDefinitionFile } from './grpc-definition-path.js';

/** Removes one definition. The requests that named it keep method and message. */
export async function deleteGrpcDefinition(
    root: string,
    workspaceId: string,
    id: string,
): Promise<void> {
    try {
        await rm(grpcDefinitionFile(root, workspaceId, id));
    } catch (error) {
        if (isMissing(error)) {
            throw new GrpcDefinitionMissingError(id);
        }

        throw error;
    }
}
