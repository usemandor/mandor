import { envStore } from '@mandor/env';
import { leavesOf } from '@mandor/ipc';
import type { Connection } from '@mandor/schema';
import { fireAndForget, shellStore } from '@mandor/shell';

import { connectionsStore } from '../connections-store.js';
import { connectionIdOf } from './connection-resource.js';
import { toggleConnection } from './toggle-connection.js';

/**
 * Dials the connections the window came back showing that asked to be dialled.
 *
 * A restored tab remembers what was being looked at, not that a socket should be opened. A
 * workspace holding a dozen connections would otherwise talk to a dozen services before the
 * user has read the window, and some of them answer by doing work. So a connection comes back
 * closed unless its own file says `autoConnect`, and even then only while its tab is on screen.
 *
 * The grid and the connections of a workspace land in the window by different doors, and on a
 * slow day either may arrive first, so the match between the two runs on every move of the
 * window until nothing is left waiting: a connection whose tab shows up later is dialled then.
 * Each one is dialled once, and the returned cleanup lets go of whatever never matched.
 *
 * A connection this window already dialled is left as it is: coming back to a workspace reads its
 * connections again, and dialling one over would cut the socket it kept.
 *
 * Nothing dials before the environments of the workspace were read: a connection that pinned none
 * takes the choice of the window, and dialled earlier it would go out with another one.
 */
export function openRestoredConnections(connections: readonly Connection[]): () => void {
    const waiting = new Set(
        connections.filter((each) => each.autoConnect === true).map((each) => each.id),
    );

    const attempt = (): void => {
        const workspaceId = shellStore.getState().activeWorkspaceId;

        if (workspaceId === null || envStore.getState().readWorkspaceId !== workspaceId) {
            return;
        }

        const shown = shownConnectionIds();

        for (const id of waiting) {
            if (!shown.has(id)) {
                continue;
            }

            waiting.delete(id);
            dial(id, workspaceId);
        }

        if (waiting.size === 0) {
            stop();
        }
    };

    const stops = [shellStore.subscribe(attempt), envStore.subscribe(attempt)];

    function stop(): void {
        for (const each of stops) {
            each();
        }
    }

    attempt();

    return stop;
}

/** Dials a connection as it stands now: it may have been edited or removed since it was read. */
function dial(id: string, workspaceId: string): void {
    const connection = connectionsStore.getState().connections.find((each) => each.id === id);

    if (connection?.autoConnect === true && !dialledBefore(id)) {
        fireAndForget(toggleConnection(connection, false, { workspaceId }));
    }
}

/** Whether this window has anything to say of a dial of this connection. */
function dialledBefore(id: string): boolean {
    const { dialed, faults, states } = connectionsStore.getState();

    return states[id] !== undefined || dialed[id] !== undefined || faults[id] !== undefined;
}

/** Which connections the grid is showing, whichever group each of their tabs ended up in. */
function shownConnectionIds(): Set<string> {
    const tabs = leavesOf(shellStore.getState().grid).flatMap((leaf) => leaf.tabs);
    const connections = tabs.filter((tab) => tab.kind === 'connection');

    return new Set(connections.map((tab) => connectionIdOf(tab.resource)));
}
