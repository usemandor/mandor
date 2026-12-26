import { envStore } from '@mandor/env';
import type { Connection } from '@mandor/schema';
import { useStore } from 'zustand';

import { connectionEnvironmentId } from '../lib/connection-environment-id.js';
import { useWorkspaceScope } from './useWorkspaceScope.js';

/** The environment a connection resolves against, followed as the window or its own one moves. */
export function useConnectionEnvironmentId(
    connection: Pick<Connection, 'environmentId'> | undefined,
): string | null {
    const workspaceId = useWorkspaceScope()?.workspaceId;
    const own = connection?.environmentId ?? null;

    return useStore(envStore, (state) =>
        workspaceId === undefined
            ? null
            : connectionEnvironmentId(state, workspaceId, { environmentId: own }),
    );
}
