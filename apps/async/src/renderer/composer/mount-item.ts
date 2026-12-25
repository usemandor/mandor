import type { ErrorCode } from '@mandor/ipc';
import type { CollectionItemFields } from '@mandor/schema';
import { askBeforeLosing, settlePendingWrites } from '@mandor/shell';

import type { ComposedKind } from './composed-kind.js';
import { type Composer, COMPOSERS } from './composers.js';
import { createLatestReadByKey } from './latest-read-by-key.js';
import { type ItemForTab, readItemIntoTab } from './read-item-into-tab.js';
import { showTab } from './show-tab.js';

/** A connection takes the item asked for last: an earlier one still on its way is dropped. */
const turnOf = createLatestReadByKey();

/** What a connection held when the person last agreed to let go of it. */
type LetGo = { content: unknown };

/** Asks before what would be lost, if anything would; nothing when the person keeps it. */
async function letGo(composer: Composer, connectionId: string): Promise<LetGo | null> {
    const content = composer.content(connectionId);
    const ask = composer.ask(connectionId);

    if (ask !== null) {
        // The question is about what is on screen.
        showTab(connectionId);

        if (!(await askBeforeLosing(ask))) {
            return null;
        }
    }

    return { content };
}

type Placing = {
    agreed: LetGo;
    composer: Composer;
    item: ItemForTab;
    latest: () => boolean;
};

/**
 * Puts what was read on the connection. What was written over it while the file was on its way is
 * asked about as anything else: the answer given before the read did not cover it.
 */
async function place(placing: Placing, fields: CollectionItemFields): Promise<ErrorCode | null> {
    const { composer, item, latest } = placing;
    let { agreed } = placing;

    while (composer.content(item.connectionId) !== agreed.content) {
        const again = await letGo(composer, item.connectionId);

        if (again === null) {
            return null;
        }

        agreed = again;
    }

    if (!latest()) {
        return null;
    }

    return composer.place(item.connectionId, item, fields) ? null : 'fs-read';
}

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

    const agreed = await letGo(composer, item.connectionId);

    if (agreed === null) {
        return;
    }

    await settlePendingWrites();

    const fault = await readItemIntoTab(item, (fields) =>
        place({ agreed, composer, item, latest }, fields),
    );

    if (fault !== null) {
        notify(fault);
    }
}
