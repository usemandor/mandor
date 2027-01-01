import type { GrpcDefinitionEntry } from '@mandor/schema';
import { fireAndForget, useFailureToast } from '@mandor/shell';
import { useEffect, useState } from 'react';
import { useStore } from 'zustand';

import { syncBridge } from '../../../app/sync-bridge.js';
import { grpcContractStore } from '../lib/grpc-contract-store.js';

/** None listed yet: the same empty list at every render, so nothing redraws for it. */
const NONE: readonly GrpcDefinitionEntry[] = [];

/** The definitions of a workspace, read when they are first looked at and when they change. */
export function useGrpcDefinitions(workspaceId: string): readonly GrpcDefinitionEntry[] {
    const fail = useFailureToast();
    const [entries, setEntries] = useState(NONE);
    const revision = useStore(grpcContractStore, (state) => state.revision);

    useEffect(() => {
        let live = true;

        fireAndForget(
            syncBridge.grpc.definitions({ workspaceId }).then((result) => {
                if (!live) {
                    return;
                }

                if (!result.ok) {
                    fail(result.error.code);

                    return;
                }

                setEntries(result.value);
            }),
        );

        return () => {
            live = false;
        };
    }, [fail, revision, workspaceId]);

    return entries;
}
