import { connectionsStore, openConnection } from '../features/connections/index.js';

/** Opens the connection of the workspace a use points at, if it is still there. */
export function openUsedConnection(workspaceId: string, id: string, aside = false): void {
    const connection = connectionsStore.getState().connections.find((each) => each.id === id);

    if (connection !== undefined) {
        openConnection(connection, { workspaceId }, { aside });
    }
}
