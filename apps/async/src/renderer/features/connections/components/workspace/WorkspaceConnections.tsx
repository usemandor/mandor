import { fireAndForget, useFailureToast, useRepoChanged } from '@mandor/shell';
import { useEffect, useEffectEvent } from 'react';

import { connectionsStore } from '../../connections-store.js';
import { useReviveOnReturn } from '../../hooks/useReviveOnReturn.js';
import { useWorkspaceScope } from '../../hooks/useWorkspaceScope.js';
import { loadConnections } from '../../lib/load-connections.js';
import { reloadConnections } from '../../lib/reload-connections.js';
import { openRestoredConnections } from '../../lib/open-restored-connections.js';

/**
 * The connections of the open workspace, read once per workspace for as long as the window
 * lives. It draws nothing.
 *
 * The read does not belong to the section: a folded section unmounts its body, and a body that
 * read on mount wiped every live state on each unfold, blanked the panel of every open
 * connection until the answer came back and dialled the restored ones a second time.
 *
 * Changing workspace changes the list: a socket stays up, and what the window knows of it is
 * there on the way back, unless the new list holds its id, which is one socket for both. Leaving
 * the origin is what forgets it all.
 */
export function WorkspaceConnections(): null {
    const notifyFailure = useEffectEvent(useFailureToast());
    const scope = useWorkspaceScope();

    useReviveOnReturn();

    useRepoChanged(
        (entity) => entity.area === 'connection' && entity.workspaceId === scope?.workspaceId,
        () => {
            if (scope !== null) {
                fireAndForget(reloadConnections(scope));
            }
        },
    );

    useEffect(() => {
        let active = true;
        let stopDialling: (() => void) | undefined;

        connectionsStore.getState().dropList();

        if (scope !== null) {
            fireAndForget(
                loadConnections(scope).then((result) => {
                    if (!active) {
                        return;
                    }

                    if (result.ok) {
                        stopDialling = openRestoredConnections(result.value);

                        return;
                    }

                    notifyFailure(result.error.code);
                }),
            );
        }

        return () => {
            active = false;
            stopDialling?.();
        };
    }, [scope]);

    return null;
}
