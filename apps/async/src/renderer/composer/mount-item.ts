import { askBeforeLosing, settlePendingWrites } from '@mandor/shell';

import type { ComposedKind } from './composed-kind.js';
import { COMPOSERS } from './composers.js';
import { type ItemForTab, readItemIntoTab } from './read-item-into-tab.js';
import { showConnection } from './show-connection.js';

/**
 * Puts an item of the collection on a connection and brings the connection to the front. One it
 * already has mounted is not read again: it shows with what was written over it. Another one only
 * takes its place once what would be lost is saved or let go of. What a tab of the item was still
 * about to write lands before the file is read.
 */
export async function mountItem(kind: ComposedKind, item: ItemForTab): Promise<void> {
    const composer = COMPOSERS[kind];

    if (composer.held(item.connectionId) === item.resource) {
        showConnection(item.connectionId);

        return;
    }

    const ask = composer.ask(item.connectionId);

    if (ask !== null) {
        // The question is about what is on screen.
        showConnection(item.connectionId);

        if (!(await askBeforeLosing(ask))) {
            return;
        }
    }

    await settlePendingWrites();
    await readItemIntoTab(item, (fields) => {
        composer.place(item.connectionId, item, fields);
    });
}
