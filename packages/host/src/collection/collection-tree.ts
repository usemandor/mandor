import { collectionPartRequestSchema, collectionTreeRequestSchema } from '@mandor/ipc';
import { readCollectionsOf, readCollectionTree } from '@mandor/store-fs';

import { rootedHandler } from '../ipc/rooted-handler.js';
import { reportUnreadable, type UnreadableDeps } from '../notice/unreadable-files.js';

/** The tree, with the files that could not be read told apart instead of silently missing. */
export function readTree({ notices, logger }: UnreadableDeps) {
    return rootedHandler(collectionTreeRequestSchema, async (root, { workspaceId }) => {
        const { nodes, warnings } = await readCollectionTree(root, workspaceId);

        reportUnreadable(notices, logger, warnings);

        return nodes;
    });
}

/** Some of its collections, for a window that holds the rest: a change in one reads that one. */
export function readPart({ notices, logger }: UnreadableDeps) {
    return rootedHandler(
        collectionPartRequestSchema,
        async (root, { collections, workspaceId }) => {
            const read = await readCollectionsOf(root, workspaceId, collections);

            reportUnreadable(notices, logger, read.warnings);

            return { standing: read.standing, nodes: read.nodes };
        },
    );
}
