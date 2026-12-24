import { settlePendingWrites } from '@mandor/shell';

import type { ComposedKind } from './composed-kind.js';
import { COMPOSERS } from './composers.js';
import { type ItemForTab, readItemIntoTab } from './read-item-into-tab.js';
import { showConnection } from './show-connection.js';

/**
 * Puts an item of the collection on a connection and brings the connection to the front. One it
 * already has mounted is not read again: it shows with what was written over it. What a tab of
 * the item was still about to write lands before the file is read.
 */
export async function mountItem(kind: ComposedKind, item: ItemForTab): Promise<void> {
    const composer = COMPOSERS[kind];

    if (composer.held(item.connectionId) === item.resource) {
        showConnection(item.connectionId);

        return;
    }

    await settlePendingWrites();
    await readItemIntoTab(item, (fields) => {
        composer.place(item.connectionId, item, fields);
    });
}
