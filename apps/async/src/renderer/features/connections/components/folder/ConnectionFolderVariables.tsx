import { FolderVariables } from '@mandor/env';
import { useStore } from 'zustand';

import { connectionsStore } from '../../connections-store.js';
import { useConnectionEnvironmentId } from '../../hooks/useConnectionEnvironmentId.js';

/**
 * The variables of a collection or a folder as Realtime resolves them: an event leaves through
 * the connection in front, so the notes weigh the rows against the environment that rules that
 * connection, its own or the one of the window.
 */
export function ConnectionFolderVariables() {
    const connection = useStore(connectionsStore, (state) =>
        state.connections.find((each) => each.id === state.activeConnectionId),
    );
    const environmentId = useConnectionEnvironmentId(connection);

    return <FolderVariables environmentId={environmentId} />;
}
