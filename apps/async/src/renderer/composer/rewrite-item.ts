import { itemPartsOf, readItemFile, writeItemFile } from '@mandor/collections';
import type { ErrorCode } from '@mandor/ipc';
import type { CollectionItemFields } from '@mandor/schema';
import { followingMoves, settlePendingWrites } from '@mandor/shell';

import { tellItemWritten } from './item-written.js';

/**
 * Reads the item of the collection a composer came from, lets `rewrite` change what the
 * composer owns of it, and writes it back with everything else of the file exactly as it was.
 * What a tab of the item still waits to write goes first: landing after, it would undo this.
 * Says why it could not, or nothing when it did.
 */
export function rewriteItem(
    resource: string,
    rewrite: (current: CollectionItemFields) => CollectionItemFields,
): Promise<ErrorCode | null> {
    // Followed from now: an item moved between the read and the write is written where it went.
    return followingMoves(() => rewriteHeld(resource, rewrite));
}

async function rewriteHeld(
    resource: string,
    rewrite: (current: CollectionItemFields) => CollectionItemFields,
): Promise<ErrorCode | null> {
    const parts = itemPartsOf(resource);

    if (parts === null) {
        return 'fs-read';
    }

    await settlePendingWrites();

    const current = await readItemFile(parts);

    if (current?.ok !== true) {
        return current?.error.code ?? 'not-found';
    }

    const result = await writeItemFile({
        fields: rewrite(current.value),
        path: parts.path,
        workspaceId: parts.workspaceId,
    });

    if (result?.ok !== true) {
        return result?.error.code ?? 'not-found';
    }

    tellItemWritten(resource, 'connection');

    return null;
}
