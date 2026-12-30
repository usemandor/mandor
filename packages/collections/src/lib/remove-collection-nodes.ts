import type { CollectionNode } from '@mandor/schema';

import { bridge, fireAndForget, reloadPins } from '@mandor/shell';

import { blankItemTabs } from './blank-item-tabs.js';
import { writeTreeAhead } from './write-ahead.js';

/**
 * Takes nodes and everything under them out of the workspace: off the tree at once, and off the
 * disk one after another, each a write of its own. The tabs of each are blanked as main takes it;
 * the first refusal stops the rest, and what did not go comes back. True when all of them went.
 */
export async function removeCollectionNodes(
    workspaceId: string,
    nodes: readonly CollectionNode[],
): Promise<boolean> {
    return writeTreeAhead(
        workspaceId,
        nodes.map((node) => ({
            change: { kind: 'remove', path: node.path },
            write: () => bridge.collections.delete({ workspaceId, path: node.path }),
            written: () => {
                blankItemTabs(workspaceId, node);
                // Read again, so the pin of what went is forgotten with it.
                fireAndForget(reloadPins(workspaceId));
            },
        })),
    );
}
