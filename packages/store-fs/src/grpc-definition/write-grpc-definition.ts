import { mkdir } from 'node:fs/promises';

import {
    type GrpcDefinition,
    type GrpcDefinitionEntry,
    grpcDefinitionFileSchema,
    type GrpcProtoFile,
    newId,
} from '@mandor/schema';

import { documentOf } from '../disk/document-of.js';
import { fileExists } from '../disk/file-exists.js';
import { FileReadError } from '../disk/file-read-error.js';
import { readDocument } from '../disk/read-document.js';
import { writeDocument } from '../disk/write-document.js';
import { grpcDefinitionFile, grpcDefinitionsDir } from './grpc-definition-path.js';
import { readGrpcDefinitionFile } from './read-grpc-definition.js';

/**
 * What a write asks for. Without an id it is a new definition, with an id minted here; with one
 * it replaces the files of a definition that is there, and keeps its name unless another comes.
 */
export type GrpcDefinitionWrite =
    | { id?: undefined; name: string; files: GrpcProtoFile[] }
    | { id: string; name?: string | undefined; files: GrpcProtoFile[] };

/** Writes one definition and answers with what a list would show of it. */
export async function writeGrpcDefinition(
    root: string,
    workspaceId: string,
    write: GrpcDefinitionWrite,
): Promise<GrpcDefinitionEntry> {
    const definition =
        write.id === undefined
            ? { id: newId(), name: write.name, files: write.files }
            : {
                  id: write.id,
                  name:
                      write.name ??
                      (await readGrpcDefinitionFile(root, workspaceId, write.id)).value.name,
                  files: write.files,
              };

    await putGrpcDefinition(root, workspaceId, definition);

    return { id: definition.id, name: definition.name };
}

/**
 * Writes a definition with this id, whether or not it is there yet. It is edited inside its own
 * document, so comments and the keys this version does not know survive.
 */
export async function putGrpcDefinition(
    root: string,
    workspaceId: string,
    { id, name, files, origin }: GrpcDefinition,
): Promise<void> {
    const path = grpcDefinitionFile(root, workspaceId, id);
    const changes = grpcDefinitionFileSchema.parse(
        origin === undefined ? { name, files } : { name, files, origin },
    );
    const existing = await readDocument(path, (input) => grpcDefinitionFileSchema.parse(input));

    if (!existing.ok && (await fileExists(path))) {
        throw new FileReadError(existing.warning);
    }

    await mkdir(grpcDefinitionsDir(root, workspaceId), { recursive: true });
    await writeDocument(path, existing.ok ? existing.document : documentOf({}), changes);
}
