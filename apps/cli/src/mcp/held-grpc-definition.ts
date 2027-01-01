import { MAX_SCHEMA_BYTES } from '@mandor/graphql';
import { loadProtoContract } from '@mandor/grpc';
import { grpcDefinitionSchema } from '@mandor/schema';
import { contentHashOf, listGrpcDefinitions, readGrpcDefinition } from '@mandor/store-fs';

import type { FoundWorkspace } from '../repos/repo-workspaces.js';
import { validated } from './validated.js';

/** The files of a definition, as the app checks them. */
const TEXTS = grpcDefinitionSchema.pick({ files: true });

export type GrpcDefinitionFiles = { path: string; text: string }[];

/** The entry of a definition that is there; an id the workspace does not have is refused. */
export async function grpcDefinitionEntry({ repo, workspace }: FoundWorkspace, id: string) {
    const { definitions } = await listGrpcDefinitions(repo.root, workspace.id);
    const found = definitions.find((definition) => definition.id === id);

    if (found === undefined) {
        throw new Error(
            `"${workspace.name}" has no gRPC definition "${id}". list_grpc_definitions gives their ids.`,
        );
    }

    return found;
}

/** The definition as it is, and the hash its next change hands back. */
export async function heldGrpcDefinition({ repo, workspace }: FoundWorkspace, id: string) {
    const { name, files } = await readGrpcDefinition(repo.root, workspace.id, id);

    return { id, name, files, hash: contentHashOf(JSON.stringify([name, files])) };
}

/** The files the app would keep, once they read as a contract, and its methods. */
export async function grpcContractOfFiles(files: GrpcDefinitionFiles) {
    const bytes = files.reduce((total, { text }) => total + Buffer.byteLength(text), 0);

    if (bytes > MAX_SCHEMA_BYTES) {
        throw new Error(`The files are over ${String(MAX_SCHEMA_BYTES)} bytes: nothing was saved.`);
    }

    const checked = validated(TEXTS, { files }, 'definition').files;
    const contract = await loadProtoContract(checked);

    return { files: checked, methods: methodsOf(contract) };
}

function methodsOf(contract: Awaited<ReturnType<typeof loadProtoContract>>) {
    return contract.services.flatMap((service) =>
        service.methods.map(({ path, kind }) => ({ method: path.replace(/^\//u, ''), kind })),
    );
}
