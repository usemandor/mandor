import type { StandingCollection } from '@mandor/interop-core';
import { reconciledOrder } from '@mandor/schema';

import { collectionEntries } from '../collection/collection-entries.js';
import { collectionDir } from '../collection/collection-path.js';
import { readCollectionsFile } from '../collection/read-collections-file.js';
import { readFolderSettings } from '../collection/read-folder-settings.js';

/** The collections of a workspace with the import that wrote each, without opening any item. */
export async function standingCollections(
    root: string,
    workspaceId: string,
): Promise<StandingCollection[]> {
    const { order } = await readCollectionsFile(root, workspaceId);
    const { folders } = await collectionEntries(collectionDir(root, workspaceId));

    return Promise.all(
        reconciledOrder(order, folders).map(async (route) => {
            const { name, importOrigin } = await readFolderSettings(root, workspaceId, route);

            return { route, name, origin: importOrigin };
        }),
    );
}
