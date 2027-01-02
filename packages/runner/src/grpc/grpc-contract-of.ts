import {
    type Contract,
    loadProtoContract,
    loadReflectionContract,
    type MissingService,
    ReflectionError,
    type ReflectionOptions,
} from '@mandor/grpc';
import type { ErrorCode } from '@mandor/ipc';
import { readGrpcDefinition } from '@mandor/store-fs';

import { endFailureOf } from './grpc-end-failure.js';
import { GrpcSendError } from './grpc-send-error.js';

/** Where the definitions of the workspace of a request are kept. */
export type DefinitionPlace = {
    root: string;
    workspaceId: string;
    definition: string | undefined;
};

/** What each way of failing to read a server is, when no call of it says more. */
const CODE_OF_READING: Record<ReflectionError['kind'], ErrorCode> = {
    cancelled: 'request-aborted',
    failed: 'grpc-reflection',
    unreachable: 'request-unreachable',
    unsupported: 'grpc-no-reflection',
};

/** A server that was not reached says so as a call would; any other reading fails as its own. */
function refusalOf(error: unknown): unknown {
    if (!(error instanceof ReflectionError)) {
        return error;
    }

    // Asking what a server offers changes nothing there, so a cut one is no doubt.
    const cut = error.end && endFailureOf(error.end, error.end.cut === true);

    if (cut !== undefined) {
        return new GrpcSendError(cut.code, cut.message);
    }

    return new GrpcSendError(CODE_OF_READING[error.kind], error.message);
}

/** A contract, and the services of the server it says nothing about. */
export type FoundContract = { contract: Contract; missing: readonly MissingService[] };

async function reflected(options: ReflectionOptions): Promise<FoundContract> {
    try {
        const { contract, missing } = await loadReflectionContract(options);

        return { contract, missing };
    } catch (error) {
        throw refusalOf(error);
    }
}

/**
 * The contract a request is sent against: the `.proto` texts of the definition it names, or what
 * its server describes.
 */
export async function grpcContractOf(
    { root, workspaceId, definition }: DefinitionPlace,
    options: ReflectionOptions,
): Promise<FoundContract> {
    if (definition === undefined) {
        return reflected(options);
    }

    const { files } = await readGrpcDefinition(root, workspaceId, definition);

    return { contract: await loadProtoContract(files), missing: [] };
}
