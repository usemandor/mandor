import type { ConnectionUse } from '@mandor/models';
import { originName } from '@mandor/shell';

import {
    connectionResource,
    connectionsStore,
    openConnection,
    settingsSectionOf,
} from '../features/connections/index.js';

/**
 * Opens the connection of the workspace a use points at, if it is still there, with its settings
 * on the section that writes the call. Answers the resource whose parts those settings paint.
 */
export function openUsedConnection({
    aside,
    id,
    section,
    workspaceId,
}: ConnectionUse): string | undefined {
    const store = connectionsStore.getState();
    const connection = store.connections.find((each) => each.id === id);

    if (connection === undefined) {
        return undefined;
    }

    openConnection(connection, { workspaceId }, { aside });

    const settings = settingsSectionOf(section);

    if (settings !== undefined) {
        store.askSettings({ connectionId: id, section: settings, workspaceId });
    }

    return connectionResource(originName(), workspaceId, id);
}
