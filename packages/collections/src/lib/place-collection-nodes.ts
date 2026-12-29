import { childPath, type CollectionNode, collectionPlace } from '@mandor/schema';

import {
    bridge,
    ancestorFolders,
    movedFolders,
    refusedFolders,
    shellStore,
    withFolders,
    type FolderMove,
    type TreeSpot,
} from '@mandor/shell';
import { collectionStore } from '../collection-store.js';
import { changeCollectionFolders, COLLECTION_TREE } from './collection-folders.js';

import { moveItemTabs } from './move-item-tabs.js';
import type { TreeStep } from './tree-writes.js';
import { writeTreeAhead } from './write-ahead.js';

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
    const moved: FolderMove[] = [];
    const selected = collectionStore.getState().selected;
    const held = shellStore.getState().openFolders[workspaceId]?.[COLLECTION_TREE] ?? [];
    const steps = nodes.map((node) => placing(workspaceId, node, spot, moved));

    const asked = nodes.map(({ path }) => ({ from: path, to: landingOf(path, spot) }));

    followSelection(selected, asked);
    followFolders(workspaceId, asked);

    if (!(await writeTreeAhead(workspaceId, steps))) {
        followSelection(selected, moved);
        changeCollectionFolders(workspaceId, (open) => refusedFolders(open, held, moved));
    }
}

/**
 * A folder stays open wherever it is moved, and the folders it lands in open, so what was moved
 * is on screen.
 */
function followFolders(workspaceId: string, moves: readonly FolderMove[]): void {
    const landing = moves.flatMap(({ to }) => ancestorFolders(to));

    changeCollectionFolders(workspaceId, (open) => withFolders(movedFolders(open, moves), landing));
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
    moved: FolderMove[],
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
function followSelection(selected: readonly string[], moved: readonly FolderMove[]): void {
    collectionStore.getState().setSelected(selected.map((path) => movedPath(path, moved)));
}

function movedPath(path: string, moved: readonly FolderMove[]): string {
    const move = moved.find(({ from }) => path === from || path.startsWith(`${from}/`));

    return move === undefined ? path : `${move.to}${path.slice(move.from.length)}`;
}
