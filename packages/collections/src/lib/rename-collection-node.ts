import type { CollectionNode } from '@mandor/schema';

import { bridge } from '@mandor/shell';

import { isGroup } from './group-nodes.js';
import { writeTreeAhead } from './write-ahead.js';

/**
 * Renames a node and answers nothing: the path is an id that stays, so no tab has to follow it.
 * The row wears the name at once. Which channel it goes through is decided by what the row
 * already knows it is, never by main looking on disk to find out.
 */
export async function renameCollectionNode(
    workspaceId: string,
    node: CollectionNode,
    name: string,
): Promise<void> {
    const request = { workspaceId, path: node.path, name };

    await writeTreeAhead(workspaceId, [
        {
            change: { kind: 'rename', path: node.path, name },
            write: () =>
                isGroup(node)
                    ? bridge.collections.renameFolder(request)
                    : bridge.collections.renameItem(request),
        },
    ]);
}
