import { loadProtoContract } from '@mandor/grpc';
import { failure, success, type Result } from '@mandor/ipc';
import { readGrpcDefinition } from '@mandor/store-fs';

import type { DispatchContext, DispatchInput } from '../request/dispatch-context.js';
import { resolveRequest } from '../request/resolve-request.js';
import { grpcConnectionOf } from './grpc-connection-of.js';
import { type FoundContract, grpcContractOf } from './grpc-contract-of.js';

/** What a server may answer reflection with: descriptors, which are never this large. */
const REFLECTION_BYTES = 32 * 1024 * 1024;

/** Reading a server waits no longer than this, whatever the request decided for its call. */
const REFLECTION_DEADLINE_MS = 30_000;

/** The definition a request names, read off the disk: its server is not asked for anything. */
async function kept(
    context: DispatchContext,
    { workspaceId }: DispatchInput,
    definition: string,
): Promise<Result<FoundContract>> {
    const { files } = await readGrpcDefinition(context.place.root, workspaceId, definition);

    return success({ contract: await loadProtoContract(files), missing: [] });
}

/**
 * The contract a request on screen is written against: the definition it names, or what its
 * server describes, reached as a send of it would reach it.
 */
export async function readGrpcContract(
    context: DispatchContext,
    input: DispatchInput,
    signal: AbortSignal,
): Promise<Result<FoundContract>> {
    const { body } = input.request;

    if (body.type !== 'grpc') {
        return failure('grpc-request-invalid', 'only a gRPC request has a contract');
    }

    const { definition } = body;

    if (definition !== undefined) {
        return kept(context, input, definition);
    }

    // The message is no part of the question, and what it leaves unfilled must not refuse it.
    const request = { ...input.request, body: { ...body, message: '' } };
    const resolved = await resolveRequest(
        context.place,
        { ...input, request },
        {
            signal,
            networkFor: context.networkFor,
            oauth: context.oauth,
            guard: context.guard,
        },
    );

    if (!resolved.ok) {
        return resolved;
    }

    const dial = { wire: resolved.value, call: body, maxReceiveBytes: REFLECTION_BYTES };
    const connection = await grpcConnectionOf(context.networkFor, dial);
    const place = { root: context.place.root, workspaceId: input.workspaceId, definition };

    return success(
        await grpcContractOf(place, { ...connection, deadlineMs: REFLECTION_DEADLINE_MS, signal }),
    );
}
