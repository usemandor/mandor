import { envStore } from '@mandor/env';
import type { SendableOf } from '@mandor/schema';
import { useRepoChanged } from '@mandor/shell';
import { useEffect } from 'react';
import { useStore } from 'zustand';

import {
    askGrpcContract,
    bumpGrpcDefinitions,
    grpcContractStore,
    holdGrpcContract,
    UNREAD_CONTRACT,
    type GrpcContractFacts,
} from '../lib/grpc-contract-store.js';
import { grpcPlaceOf } from '../lib/grpc-place.js';
import { requestPartsOf } from '../lib/request-parts.js';

export type GrpcContractAsk = { ask: () => void; facts: GrpcContractFacts };

/**
 * The contract of a gRPC request. A definition of the workspace is read as soon as it is looked at,
 * and again when the definitions change; a server is asked only when the person asks for it.
 */
export function useGrpcContract(resource: string, request: SendableOf<'grpc'>): GrpcContractAsk {
    const workspaceId = requestPartsOf(resource)?.workspaceId ?? '';
    const environmentId = useStore(
        envStore,
        (state) => state.activeEnvironmentIds[workspaceId] ?? null,
    );
    const place = grpcPlaceOf(request, workspaceId, environmentId);
    const facts = useStore(grpcContractStore, (state) => state.facts[place] ?? UNREAD_CONTRACT);
    const revision = useStore(grpcContractStore, (state) => state.revision);
    const stale = request.grpc.definition !== undefined && facts.revision !== revision;

    useRepoChanged(
        (entity) => entity.area === 'grpc-definition' && entity.workspaceId === workspaceId,
        bumpGrpcDefinitions,
    );

    // Looking at what another request of the place read holds it too.
    useEffect(() => {
        holdGrpcContract(resource, place);
    }, [place, resource]);

    useEffect(() => {
        if (stale) {
            askGrpcContract(place, resource);
        }
    }, [place, resource, revision, stale]);

    return {
        ask: () => {
            askGrpcContract(place, resource);
        },
        facts,
    };
}
