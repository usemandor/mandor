import type { Connection } from '@mandor/schema';

import { asyncBridge } from '../../../app/async-bridge.js';

import { openSocket } from './open-socket.js';
import { reportFailure } from './report-failure.js';
import type { WorkspaceScope } from './workspace-scope.js';

/**
 * Takes the connection to the address the document says now: closes the socket it holds and dials
 * again. The dial only follows a close that main accepted; a refusal is told on the timeline,
 * the way the switch reports it, and the socket stays as it was.
 */
export async function reconnectConnection(
    connection: Connection,
    scope: WorkspaceScope,
): Promise<void> {
    const closed = await asyncBridge.ws.close({ connectionId: connection.id });

    if (!closed.ok) {
        reportFailure(connection.id, closed.error);

        return;
    }

    await openSocket(connection, scope);
}
