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

/**
 * What of it a window does not keep: a change in one collection reads that one, and so does one
 * the window has not heard of.
 */
export function readPart({ notices, logger }: UnreadableDeps) {
    return rootedHandler(collectionPartRequestSchema, async (root, { kept, workspaceId }) => {
        const held = new Set(kept);
        const read = await readCollectionsOf(root, workspaceId, (name) => !held.has(name));

        reportUnreadable(notices, logger, read.warnings);

        return { standing: read.standing, nodes: read.nodes };
    });
}
