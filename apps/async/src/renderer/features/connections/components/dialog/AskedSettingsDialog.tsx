import { useMessages } from '@mandor/i18n';
import { useStore } from 'zustand';

import { connectionsStore } from '../../connections-store.js';
import { ConnectionSettingsDialog } from './ConnectionSettingsDialog.js';

/**
 * The settings somebody asked for from outside the list, like the uses of a model: the same
 * dialog a row opens, on the section asked for.
 */
export function AskedSettingsDialog() {
    const labels = useMessages('connections');
    const asked = useStore(connectionsStore, (state) => state.askedSettings);
    const connection = useStore(connectionsStore, (state) =>
        state.connections.find((each) => each.id === asked?.connectionId),
    );

    if (asked === undefined || connection === undefined) {
        return null;
    }

    return (
        <ConnectionSettingsDialog
            closeLabel={labels('close')}
            connection={connection}
            initialSection={asked.section}
            onOpenChange={() => {
                connectionsStore.getState().askSettings(undefined);
            }}
            open
            scope={{ workspaceId: asked.workspaceId }}
        />
    );
}
