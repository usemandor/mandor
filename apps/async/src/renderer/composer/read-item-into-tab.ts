import type { ErrorCode } from '@mandor/ipc';
import type { CollectionItemFields } from '@mandor/schema';

import { readItemFile } from '@mandor/collections';

import { showTab } from './show-tab.js';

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
 * hands what the file held to `place`. Answers why nothing landed: the file could not be read,
 * or whatever `place` says of it. The tab could have closed while the file was being read, and a
 * composer nobody sees is nobody's to fill.
 */
export async function readItemIntoTab(
    input: ItemForTab,
    place: (fields: CollectionItemFields) => Promise<ErrorCode | null>,
): Promise<ErrorCode | null> {
    const result = await readItemFile(input);

    // Nothing there: the request for it was refused or it went, and that was said.
    if (result === null || !showTab(input.connectionId)) {
        return null;
    }

    return result.ok ? place(result.value) : result.error.code;
}
