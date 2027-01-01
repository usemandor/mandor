import { envStore } from '@mandor/env';
import {
    releaseGrpcContracts,
    useGrpcContract,
    type GrpcContractAsk,
    type GrpcContractRead,
} from '@mandor/grpc-editor';
import type { SendableOf } from '@mandor/schema';
import { useStore } from 'zustand';

import { syncBridge } from '../../../app/sync-bridge.js';
import { grpcPlaceOf } from '../lib/grpc-place.js';
import { requestPartsOf } from '../lib/request-parts.js';
import { sendInputOf } from '../lib/send-input.js';
import { requestsStore } from '../requests-store.js';

// A tab that closes forgets its request: what was read for it is no longer pointed at.
requestsStore.subscribe(({ requests }, before) => {
    if (requests !== before.requests) {
        releaseGrpcContracts((resource) => resource in requests);
    }
});

/** The contract of a gRPC request, off its definition or off the server it points at. */
export function useRequestGrpcContract(
    resource: string,
    request: SendableOf<'grpc'>,
): GrpcContractAsk {
    const workspaceId = requestPartsOf(resource)?.workspaceId ?? '';
    const environmentId = useStore(
        envStore,
        (state) => state.activeEnvironmentIds[workspaceId] ?? null,
    );

    return useGrpcContract({
        fromDefinition: request.grpc.definition !== undefined,
        holder: resource,
        place: grpcPlaceOf(request, workspaceId, environmentId),
        reader: () => readerOf(resource),
        workspaceId,
    });
}

function readerOf(resource: string): GrpcContractRead | null {
    const input = sendInputOf(resource);

    return input === null ? null : () => syncBridge.grpc.contract(input);
}
