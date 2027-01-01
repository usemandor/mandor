import { type GrpcDefinitionEntry, grpcDefinitionFileSchema } from '@mandor/schema';

import { writeDocument } from '../disk/write-document.js';
import { grpcDefinitionFile } from './grpc-definition-path.js';
import { readGrpcDefinitionFile } from './read-grpc-definition.js';

/** Gives a definition another name, inside its own file: the texts are not touched. */
export async function renameGrpcDefinition(
    root: string,
    workspaceId: string,
    id: string,
    name: string,
): Promise<GrpcDefinitionEntry> {
    const valid = grpcDefinitionFileSchema.shape.name.parse(name);
    const { document } = await readGrpcDefinitionFile(root, workspaceId, id);

    await writeDocument(grpcDefinitionFile(root, workspaceId, id), document, { name: valid });

    return { id, name: valid };
}
