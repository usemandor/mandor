import type { Connection } from '@mandor/schema';
import { useStore } from 'zustand';

import { connectionsStore } from '../connections-store.js';
import { connectionGrpcPlace } from '../lib/connection-grpc-place.js';
import { useConnectionEnvironmentId } from './useConnectionEnvironmentId.js';
import { useWorkspaceScope } from './useWorkspaceScope.js';

type ConnectionGrpcPlace = {
    connection: Connection | undefined;
    place: string;
    workspaceId: string;
};

/** Where the contract of a connection is filed, with the connection it was worked out from. */
export function useConnectionGrpcPlace(connectionId: string): ConnectionGrpcPlace {
    const workspaceId = useWorkspaceScope()?.workspaceId ?? '';
    const connection = useStore(connectionsStore, (state) =>
        state.connections.find(({ id }) => id === connectionId),
    );
    const environmentId = useConnectionEnvironmentId(connection);
    const place = connectionGrpcPlace(workspaceId, connection, environmentId);

    return { connection, place, workspaceId };
}
