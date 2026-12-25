import type { ErrorCode } from '@mandor/ipc';
import { askBeforeLosing, settlePendingWrites } from '@mandor/shell';

import type { ComposedKind } from './composed-kind.js';
import { COMPOSERS } from './composers.js';
import { createLatestReadByKey } from './latest-read-by-key.js';
import { type ItemForTab, readItemIntoTab } from './read-item-into-tab.js';
import { showTab } from './show-tab.js';

/** A connection takes the item asked for last: an earlier one still on its way is dropped. */
const turnOf = createLatestReadByKey();

/**
 * Puts an item of the collection on a connection and brings the connection to the front. One it
 * already has mounted is not read again: it shows with what was written over it. Another one only
 * takes its place once what would be lost is saved or let go of. What a tab of the item was still
 * about to write lands before the file is read. A file that cannot be read, or that is no such
 * item, mounts nothing and is told.
 */
export async function mountItem(
    kind: ComposedKind,
    item: ItemForTab,
    notify: (code: ErrorCode) => void,
): Promise<void> {
    const composer = COMPOSERS[kind];
    const latest = turnOf(item.connectionId);

    if (composer.held(item.connectionId) === item.resource) {
        showTab(item.connectionId);

        return;
    }

    const ask = composer.ask(item.connectionId);

    if (ask !== null) {
        // The question is about what is on screen.
        showTab(item.connectionId);

        if (!(await askBeforeLosing(ask))) {
            return;
        }
    }

    await settlePendingWrites();

    const fault = await readItemIntoTab(item, (fields) => {
        const placed = !latest() || composer.place(item.connectionId, item, fields);

        return Promise.resolve(placed ? null : 'fs-read');
    });

    if (fault !== null) {
        notify(fault);
    }
}
