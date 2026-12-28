import { childPath, type CollectionNode, collectionPlace } from '@mandor/schema';

import { bridge, type TreeSpot } from '@mandor/shell';
import { collectionStore } from '../collection-store.js';

import { moveItemTabs } from './move-item-tabs.js';
import type { TreeStep } from './tree-writes.js';
import { writeAhead } from './write-ahead.js';

/** Where a node was, and where it is now. */
type Moved = { from: string; to: string };

/**
 * Puts nodes where a drag or a keypress left them, all at once on screen and one after another
 * on disk, in the same spot, so they land together and in the order they had. The first refusal
 * stops the rest, and what did not move goes back.
 */
export async function placeCollectionNodes(
    workspaceId: string,
    nodes: readonly CollectionNode[],
    spot: TreeSpot,
): Promise<void> {
    const moved: Moved[] = [];
    const selected = collectionStore.getState().selected;
    const steps = nodes.map((node) => placing(workspaceId, node, spot, moved));

    followSelection(
        selected,
        nodes.map(({ path }) => ({ from: path, to: landingOf(path, spot) })),
    );

    if (!(await writeAhead(workspaceId, steps))) {
        followSelection(selected, moved);
    }
}

function landingOf(path: string, { parent }: TreeSpot): string {
    return childPath(parent, collectionPlace(path).name);
}

/**
 * Staying among the same siblings is an order and nothing else, so it goes through the channel
 * that writes one file; changing folder carries the node and settles where it lands in the same
 * call, never in a second one.
 */
function placing(
    workspaceId: string,
    node: CollectionNode,
    spot: TreeSpot,
    moved: Moved[],
): TreeStep {
    const { parent, name } = collectionPlace(node.path);
    const { before } = spot;
    const from = node.path;
    const to = landingOf(from, spot);

    return {
        change: { kind: 'place', from, to, parent: spot.parent, before },
        write: () =>
            parent === spot.parent
                ? bridge.collections.reorder({ workspaceId, parent, name, before })
                : bridge.collections.move({ workspaceId, from, kind: node.kind, to, before }),
        written: () => {
            moved.push({ from, to });

            if (to !== from) {
                moveItemTabs(workspaceId, node, to);
            }
        },
    };
}

/** Whatever was taken at or under a path that moves follows it. */
function followSelection(selected: readonly string[], moved: readonly Moved[]): void {
    collectionStore.getState().setSelected(selected.map((path) => movedPath(path, moved)));
}

function movedPath(path: string, moved: readonly Moved[]): string {
    const move = moved.find(({ from }) => path === from || path.startsWith(`${from}/`));

    return move === undefined ? path : `${move.to}${path.slice(move.from.length)}`;
}
