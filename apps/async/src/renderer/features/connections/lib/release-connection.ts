import { releaseGrpcContracts } from '@mandor/grpc-editor';
import type { Connection, ResourceUri } from '@mandor/schema';
import { fireAndForget } from '@mandor/shell';

import { activityStore } from '../../../activity/activity-store.js';
import { MESSAGE_STORES } from '../../../events/composer-events-store.js';
import { asyncBridge } from '../../../app/async-bridge.js';
import { liveOperationsStore } from '../../../operation-composer/live-operations-store.js';
import { operationComposerStore } from '../../../operation-composer/operation-composer-store.js';
import { connectionsStore } from '../connections-store.js';
import { liveBrokerStore } from '../live-broker-store.js';

/**
 * What the connection stops holding when its view closes: the socket, and the buffer of what
 * came through it. The connection itself stays in the collection with its configuration, so
 * opening it again is one click and nothing was lost but the frames already read.
 *
 * The close goes to main whatever state the window last saw: main may still hold a socket the
 * window reads as closed — a retry waiting out its backoff — and closing an id main does not
 * hold is already a no-op there. That is why the mark of a connection that ran out of tries goes
 * here too: main let go of it then, so no state will come back to take it away, and a view the
 * person closed is not one to open again when the network returns.
 */
export function releaseConnection(connectionId: string, resource: ResourceUri): void {
    fireAndForget(asyncBridge.ws.close({ connectionId }));
    activityStore.getState().clearActivity(resource);

    for (const store of MESSAGE_STORES) {
        store.getState().clear(connectionId);
    }

    operationComposerStore.getState().clear(connectionId);
    liveOperationsStore.getState().clear(connectionId);
    releaseGrpcContracts((holder) => holder !== connectionId);
    connectionsStore.getState().setRevivable(connectionId, false);
}

function hangUp(connectionId: string, recorded: boolean): void {
    if (recorded) {
        fireAndForget(asyncBridge.record.stop({ connectionId }));
    }

    fireAndForget(asyncBridge.ws.close({ connectionId }));
}

/**
 * A connection whose file somebody else deleted: its tab has nothing left to send or to close it
 * with, so what is live of it ends here. What came through it stays until the tab is closed.
 */
export function releaseDeleted(connectionId: string): void {
    const { recordings, setRevivable } = connectionsStore.getState();

    setRevivable(connectionId, false);
    hangUp(connectionId, recordings[connectionId]?.active === true);
}

/**
 * An id names one socket in main and one state here, and an imported connection takes the name of
 * its server, so two workspaces can list the same one. Before a list is shown, the sockets another
 * workspace holds under its ids are let go: they would read, and be sent through, as connections
 * of this one. What came through them stays with their resource, and what was half written stays
 * in the composer.
 */
export function releaseNamesakes(workspaceId: string, listed: readonly Connection[]): void {
    const { homes, recordings, releaseSocket, setHomes } = connectionsStore.getState();
    const taken = listed.filter(({ id }) => (homes[id] ?? workspaceId) !== workspaceId);

    for (const { id: connectionId } of taken) {
        releaseSocket(connectionId);
        liveOperationsStore.getState().clear(connectionId);
        liveBrokerStore.getState().forget(connectionId);

        hangUp(connectionId, recordings[connectionId]?.active === true);
    }

    setHomes(workspaceId, listed);
}
