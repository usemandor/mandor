import { collectionPartRequestSchema, collectionTreeRequestSchema } from '@mandor/ipc';
import { collectionDir, readCollectionsOf, readCollectionTree } from '@mandor/store-fs';
import { join, sep } from 'node:path';

import { rootedHandler } from '../ipc/rooted-handler.js';
import { type Looked, reportUnreadable, type UnreadableDeps } from '../notice/unreadable-files.js';

/** What a read of the collections looks at: every file of them but the ones it was not to read. */
function lookedAt(root: string, workspaceId: string, skipped: readonly string[]): Looked {
    const all = collectionDir(root, workspaceId);
    const unread = skipped.map((name) => `${join(all, name)}${sep}`);

    return (path) =>
        path.startsWith(`${all}${sep}`) && !unread.some((folder) => path.startsWith(folder));
}

/** The tree, with the files that could not be read told apart instead of silently missing. */
export function readTree({ notices, logger }: UnreadableDeps) {
    return rootedHandler(collectionTreeRequestSchema, async (root, { workspaceId }) => {
        const { nodes, warnings } = await readCollectionTree(root, workspaceId);

        reportUnreadable(notices, logger, warnings, lookedAt(root, workspaceId, []));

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

        const skipped = read.standing.filter((name) => held.has(name));
        const looked = lookedAt(root, workspaceId, skipped);

        reportUnreadable(notices, logger, read.warnings, looked);

        return { standing: read.standing, nodes: read.nodes };
    });
}
