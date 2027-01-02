import type { Connection } from '@mandor/schema';
import type { ErrorCode } from '@mandor/ipc';
import { fireAndForget } from '@mandor/shell';
import { useEffect, useEffectEvent } from 'react';

import { asyncBridge } from '../../../app/async-bridge.js';
import { connectionDefaultsStore } from '../connection-defaults-store.js';
import { connectionsStore } from '../connections-store.js';
import { openSocket } from '../lib/open-socket.js';
import { revivableConnections } from '../lib/revivable-connections.js';
import type { WorkspaceScope } from '../lib/workspace-scope.js';
import { useWorkspaceScope } from './useWorkspaceScope.js';

/**
 * The failures of a dial that found no network yet: an `online` can come before the network
 * carries anything, so the connection waits for the next return. A server that answered and
 * refused is not one of them: the network was back, and the refusal is the person's to read.
 */
const NOT_BACK_YET: ReadonlySet<ErrorCode> = new Set<ErrorCode>([
    'ws-open-timeout',
    'ws-open-unreachable',
]);

/** Dials the connection again, and marks it once more if the dial found no network. */
async function reopen(connection: Connection, scope: WorkspaceScope): Promise<void> {
    if (await openSocket(connection, scope)) {
        return;
    }

    const store = connectionsStore.getState();
    const fault = store.faults[connection.id];

    if (fault !== undefined && NOT_BACK_YET.has(fault.code)) {
        store.setRevivable(connection.id, true);
    }
}

/**
 * Opens again, when the network returns, the connections that ran out of tries while it was
 * gone. It asks nobody and tells nobody: the console of each connection already says it opened.
 * The ones main still holds, open or waiting their next try, it asks main to check.
 *
 * Each connection loses its mark before it is dialled, so one return of the network is one
 * attempt, and a second one with no new drop in between has nothing left to open; a dial that
 * found no network yet gives the mark back for the next one. Without a workspace there is nothing
 * to dial with, and the marks stay for the next return.
 */
export function useReviveOnReturn(): void {
    const scope = useWorkspaceScope();
    const revive = useEffectEvent(() => {
        fireAndForget(asyncBridge.ws.checkLines());

        if (scope === null) {
            return;
        }

        const store = connectionsStore.getState();
        const { defaults } = connectionDefaultsStore.getState();

        for (const connection of revivableConnections(store, defaults)) {
            store.setRevivable(connection.id, false);
            fireAndForget(reopen(connection, scope));
        }
    });

    useEffect(() => {
        window.addEventListener('online', revive);

        return () => {
            window.removeEventListener('online', revive);
        };
    }, []);
}
