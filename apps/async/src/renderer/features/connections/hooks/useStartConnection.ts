import { useMessages } from '@mandor/i18n';
import type { ConnectionTransport } from '@mandor/schema';
import { fireAndForget, useFailureToast } from '@mandor/shell';

import { startConnection } from '../lib/start-connection.js';
import { useWorkspaceScope } from './useWorkspaceScope.js';

/** Starts a connection of a transport in the workspace on screen; nothing while there is none. */
export function useStartConnection(): ((transport: ConnectionTransport) => void) | undefined {
    const messages = useMessages('connections');
    const notifyFailure = useFailureToast();
    const scope = useWorkspaceScope();

    if (scope === null) {
        return undefined;
    }

    return (transport) => {
        fireAndForget(
            startConnection({
                name: messages('newConnection'),
                notify: notifyFailure,
                scope,
                transport,
            }),
        );
    };
}
