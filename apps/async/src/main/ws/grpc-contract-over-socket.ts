import {
    success,
    wsGrpcContractRequestSchema,
    type GrpcContractSummary,
    type Result,
} from '@mandor/ipc';
import { grpcContractSummary } from '@mandor/runner';

import type { CallDeps } from './call-sockets.js';
import { socketFailure } from './socket-attempt.js';
import { socketRequestOf } from './socket-request.js';

/**
 * Reads the contract the methods of a connection are picked from, again each time it is asked: a
 * definition of the workspace, or what the server of the open channel describes.
 */
export async function readContractOverSocket(
    deps: CallDeps,
    raw: unknown,
): Promise<Result<GrpcContractSummary>> {
    const request = socketRequestOf(wsGrpcContractRequestSchema, raw, deps.readSecret);

    if (!request.ok) {
        return request;
    }

    const { data, place } = request.value;
    const { connectionId, workspaceId, definition } = data;

    try {
        const asks = definition === undefined && deps.opened.has(connectionId);
        const channel = asks ? deps.manager.calls.channel(connectionId) : undefined;
        const where = { root: place.root, workspaceId, definition };
        const { contract, missing } = await deps.contracts.read(where, channel);

        return success(grpcContractSummary(contract, missing));
    } catch (error) {
        return socketFailure('grpc-reflection', error);
    }
}
