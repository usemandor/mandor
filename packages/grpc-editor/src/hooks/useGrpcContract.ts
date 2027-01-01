import { useRepoChanged } from '@mandor/shell';
import { useEffect, useEffectEvent } from 'react';
import { useStore } from 'zustand';

import {
    askGrpcContract,
    bumpGrpcDefinitions,
    grpcContractStore,
    holdGrpcContract,
    UNREAD_CONTRACT,
    type GrpcContractFacts,
    type GrpcContractRead,
} from '../lib/grpc-contract-store.js';

export type GrpcContractAsk = { ask: () => void; facts: GrpcContractFacts };

type GrpcContractSource = {
    /** The tab or connection that looks at it. */
    holder: string;
    /** What the contract is read for: two of one place share what was read. */
    place: string;
    workspaceId: string;
    /** Whether it comes from a definition of the workspace, read as soon as it is looked at. */
    fromDefinition: boolean;
    /** How to read it now; nothing while there is no one to ask. */
    reader: () => GrpcContractRead | null;
};

/**
 * A gRPC contract as one holder looks at it. A definition of the workspace is read at once, and
 * again when the definitions change; a server is asked only when the person asks for it.
 */
export function useGrpcContract({
    fromDefinition,
    holder,
    place,
    reader,
    workspaceId,
}: GrpcContractSource): GrpcContractAsk {
    const facts = useStore(grpcContractStore, (state) => state.facts[place] ?? UNREAD_CONTRACT);
    const revision = useStore(grpcContractStore, (state) => state.revision);
    const stale = fromDefinition && facts.revision !== revision;

    useRepoChanged(
        (entity) => entity.area === 'grpc-definition' && entity.workspaceId === workspaceId,
        bumpGrpcDefinitions,
    );

    function ask(): void {
        const read = reader();

        if (read !== null) {
            askGrpcContract(place, holder, read);
        }
    }

    const askStale = useEffectEvent(ask);

    // Looking at what another holder of the place read holds it too.
    useEffect(() => {
        holdGrpcContract(holder, place);
    }, [holder, place]);

    useEffect(() => {
        if (stale) {
            askStale();
        }
    }, [holder, place, revision, stale]);

    return { ask, facts };
}
