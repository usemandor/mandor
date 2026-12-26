import { envStore } from '@mandor/env';
import type { Connection } from '@mandor/schema';

import { connectionsStore } from '../connections-store.js';
import { connectionEnvironmentId } from './connection-environment-id.js';

/**
 * The environment what crosses a socket resolves with: the one it was dialed with, which main
 * keeps for as long as the socket lasts, whatever the window chooses meanwhile. With no socket to
 * speak of, the one that rules the connection now.
 */
export function socketEnvironmentId(workspaceId: string, connection: Connection): string | null {
    const dialed = connectionsStore.getState().dialed[connection.id];

    if (dialed !== undefined) {
        return dialed.environmentId;
    }

    return connectionEnvironmentId(envStore.getState(), workspaceId, connection);
}
