import type { CollectionItemFields } from '@mandor/schema';

import { asyncBridge } from '../app/async-bridge.js';
import { showConnection } from './show-connection.js';

/** The item of the collection a connection's composer is asked to hold, and where it goes. */
export type ItemForTab = {
    connectionId: string;
    name: string;
    path: string;
    resource: string;
    workspaceId: string;
};

/**
 * Reads the item and, when the tab it goes to is still open, brings that tab to the front and
 * hands what the file held to `place`: nothing when it could not be read, so the composer still
 * opens, empty. The tab could have closed while the file was being read, and a composer nobody
 * sees is nobody's to fill.
 */
export async function readItemIntoTab(
    input: ItemForTab,
    place: (fields: CollectionItemFields | null) => void,
): Promise<void> {
    const result = await asyncBridge.collections.readItem({
        path: input.path,
        workspaceId: input.workspaceId,
    });

    if (!showConnection(input.connectionId)) {
        return;
    }

    place(result.ok ? result.value : null);
}
