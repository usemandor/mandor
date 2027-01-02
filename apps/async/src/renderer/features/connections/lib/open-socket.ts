import { envStore } from '@mandor/env';
import { type Connection, openFieldsOf } from '@mandor/schema';
import { settlePendingWrites } from '@mandor/shell';

import { asyncBridge } from '../../../app/async-bridge.js';
import { connectionDefaultsStore } from '../connection-defaults-store.js';
import { connectionsStore } from '../connections-store.js';

import { addressToKeep } from './address-to-keep.js';
import { connectionEnvironmentId } from './connection-environment-id.js';
import { dialedTargetOf } from './dialed-target.js';
import type { WorkspaceScope } from './workspace-scope.js';

/** How one open goes: `skipScripts` dials past the scripts, for the way out of a broken one. */
export type OpenSocketWay = { skipScripts?: boolean };

/**
 * Asks main to open the socket and says whether it came up. The visible state arrives as a push,
 * never invented; a refusal lands on the connection as a code, and a new attempt clears the
 * previous one. Whoever was going to send through it reads the answer and stops. Main reads the
 * variables from disk: what was typed a moment ago has to reach it first. The scripts travel with
 * the open, as they are now: main runs `onBeforeConnect` before it dials, unless the open says to
 * skip them.
 */
export async function openSocket(
    connection: Connection,
    scope: WorkspaceScope,
    way: OpenSocketWay = {},
): Promise<boolean> {
    connectionsStore.getState().setConnectionError(connection.id, null);
    // The person asked, or the network did for them: either way the connection is no longer waiting.
    connectionsStore.getState().setRevivable(connection.id, false);
    await settlePendingWrites();

    const environmentId = connectionEnvironmentId(
        envStore.getState(),
        scope.workspaceId,
        connection,
    );

    const { defaults } = connectionDefaultsStore.getState();

    // Before the open: the pushes of state arrive while it waits, and the bar reads this with them.
    connectionsStore
        .getState()
        .setDialed(connection.id, dialedTargetOf(connection, environmentId, defaults));

    const opened = await asyncBridge.ws.open({
        connectionId: connection.id,
        ...scope,
        environmentId,
        ...openFieldsOf(
            { ...connection, url: addressToKeep(connection.url, connection.transport) },
            defaults,
        ),
        ...(way.skipScripts === true ? { skipScripts: true } : {}),
    });

    // A cancel is the person's own: they closed it or opened it again, and nothing failed. It may
    // have been replaced by another open that already left its own target, so it leaves that one.
    if (!opened.ok && opened.error.code !== 'ws-open-cancelled') {
        connectionsStore.getState().setDialed(connection.id, undefined);
        connectionsStore
            .getState()
            .setConnectionError(
                connection.id,
                opened.error.code,
                opened.error.message,
                opened.error.answer,
            );
    }

    return opened.ok;
}
