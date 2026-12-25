import {
    chooseByKey,
    fingerprintOf,
    type ExistingResource,
    type KeyHandlers,
} from '@mandor/interop-core';
import type { CollectionNode } from '@mandor/schema';

import { readCollectionsOf, readCollectionTree } from '../collection/read-collection-tree.js';
import { readFolderFile, readFolderSettings } from '../collection/read-folder-settings.js';
import { readItem } from '../collection/read-item.js';
import { ownFingerprint } from './own-collection.js';

/**
 * The collections a workspace holds with all that hangs from them, as the plan sees them: every
 * folder with no origin, and every item with whatever import wrote it. With `collections` named,
 * only those are read; all of them without.
 */
export async function existingNodesOf(
    root: string,
    workspaceId: string,
    collections?: readonly string[],
): Promise<ExistingResource[]> {
    const { nodes } =
        collections === undefined
            ? await readCollectionTree(root, workspaceId)
            : await readCollectionsOf(root, workspaceId, (name) => collections.includes(name));

    return nodesOf(root, workspaceId, nodes);
}

async function nodesOf(
    root: string,
    workspaceId: string,
    nodes: readonly CollectionNode[],
): Promise<ExistingResource[]> {
    const found: ExistingResource[] = [];
    const readers = readersOf(root, workspaceId);

    for (const node of nodes) {
        found.push(...(await chooseByKey(readers, node.kind, node)));
    }

    return found;
}

/** How each kind of node reads: itself first, then what hangs from it. */
function readersOf(
    root: string,
    workspaceId: string,
): KeyHandlers<'kind', CollectionNode, Promise<ExistingResource[]>> {
    return {
        collection: async (node) => {
            const file = await readFolderSettings(root, workspaceId, node.path);

            return [
                {
                    place: 'collection',
                    route: node.path,
                    name: node.name,
                    origin: file.importOrigin,
                    fingerprint: ownFingerprint(file),
                },
                ...(await nodesOf(root, workspaceId, node.children)),
            ];
        },
        folder: async (node) => [
            {
                place: 'folder',
                route: node.path,
                name: node.name,
                fingerprint: await folderFingerprintOf(root, workspaceId, node.path),
            },
            ...(await nodesOf(root, workspaceId, node.children)),
        ],
        item: async (node) => {
            const item = await readItem(root, workspaceId, node.path);

            return [
                {
                    place: 'item',
                    route: node.path,
                    name: node.name,
                    origin: item.origin,
                    itemKind: item.kind,
                    // What the mapper hashed when it wrote the item: the name, the tags it brought
                    // and the body, and nothing else of the envelope around them.
                    fingerprint: fingerprintOf({
                        name: item.name,
                        ...(item.tags.length === 0 ? {} : { tags: item.tags }),
                        ...item.body,
                    }),
                },
            ];
        },
    };
}

/**
 * The name and the settings the file of a folder holds, as one hash: what an update compares to
 * tell it would write what is already there. A folder without a file has nothing read, so the
 * update that would make its file is never told to change nothing.
 */
async function folderFingerprintOf(
    root: string,
    workspaceId: string,
    path: string,
): Promise<string | undefined> {
    const file = await readFolderFile(root, workspaceId, path);

    return file === undefined ? undefined : ownFingerprint(file);
}
