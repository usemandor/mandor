import { type CollectionItem, isSentOverHttp } from '@mandor/schema';
import { z } from 'zod';

import { sentBodyOf } from './unkept-of-item.js';
import { walkedFolders, type WalkedLevel } from './walked-folders.js';
import type { WorkspaceData } from './workspace-data.js';

/** A request as its servers are worked out: its url, and the levels its variables come from. */
export type PlacedRequest = {
    url: string;
    /** Its folders, the closest first, and its collection last. */
    levels: readonly WalkedLevel[];
};

/** The outline asks too, of items that do not read: one of those is sent nowhere. */
const addressSchema = z.object({ url: z.string().default('').catch('') });

export function placedRequestOf(
    item: CollectionItem,
    levels: readonly WalkedLevel[],
): PlacedRequest {
    return { url: addressSchema.parse(sentBodyOf(item)).url, levels };
}

/** The requests a document writes as operations, each with its levels: folders first, parents first. */
export function requestsOfWorkspace(workspace: WorkspaceData): PlacedRequest[] {
    return workspace.collections.flatMap((collection) => {
        const folders = walkedFolders(collection.folders, undefined, [], [collection]);
        const inside = folders.flatMap(({ folder, levels }) =>
            folder.items.map((item) => ({ item, levels })),
        );
        const top = collection.items.map((item) => ({ item, levels: [collection] }));

        return [...inside, ...top]
            .filter(({ item }) => isSentOverHttp(item.kind))
            .map(({ item, levels }) => placedRequestOf(item, levels));
    });
}
