import { type GrpcDefinition, grpcDefinitionFileSchema } from '@mandor/schema';

import { fileExists } from '../disk/file-exists.js';
import { FileReadError } from '../disk/file-read-error.js';
import { type DocumentRead, readDocument } from '../disk/read-document.js';
import { GrpcDefinitionMissingError } from './grpc-definition-missing-error.js';
import { grpcDefinitionFile } from './grpc-definition-path.js';

/** The file of a definition as it was read: the document to edit in place, and what it says. */
export type GrpcDefinitionRead = Extract<
    DocumentRead<ReturnType<typeof grpcDefinitionFileSchema.parse>>,
    { ok: true }
>;

/** Reads the file of a definition that must be there; one that cannot be read is refused. */
export async function readGrpcDefinitionFile(
    root: string,
    workspaceId: string,
    id: string,
): Promise<GrpcDefinitionRead> {
    const path = grpcDefinitionFile(root, workspaceId, id);
    const read = await readDocument(path, (input) => grpcDefinitionFileSchema.parse(input));

    if (read.ok) {
        return read;
    }

    if (!(await fileExists(path))) {
        throw new GrpcDefinitionMissingError(id);
    }

    throw new FileReadError(read.warning);
}

/** One definition with the texts of its files, as they are on disk. */
export async function readGrpcDefinition(
    root: string,
    workspaceId: string,
    id: string,
): Promise<GrpcDefinition> {
    const { value } = await readGrpcDefinitionFile(root, workspaceId, id);

    return { id, ...value };
}
