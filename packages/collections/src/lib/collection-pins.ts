import type { CollectionNode } from '@mandor/schema';
import { createPinnedOrder, fireAndForget, pinsStore, type TreeSpot } from '@mandor/shell';

import { collectionStore } from '../collection-store.js';
import { placeCollectionNodes } from './place-collection-nodes.js';

export const collectionPins = createPinnedOrder<CollectionNode>(pinKeyOf);

/** Only the collections of the first level are pinned, each by the name of its folder. */
function pinKeyOf(node: CollectionNode): string | null {
    if (node.kind !== 'collection') {
        return null;
    }

    return node.path;
}

/** The collections as the tree draws them right now. */
export function drawnCollections(): readonly CollectionNode[] {
    return collectionPins.drawn(
        collectionStore.getState().nodes,
        pinsStore.getState().drawn.collections,
    );
}

/** Puts nodes where they were left on the drawn tree: what the disk takes of that move. */
export function placeDrawnNodes(
    workspaceId: string,
    nodes: readonly CollectionNode[],
    spot: TreeSpot,
): void {
    const moves = collectionPins.moves(
        collectionStore.getState().nodes,
        pinsStore.getState().drawn.collections,
        { dragged: nodes, spot },
    );

    for (const move of moves) {
        fireAndForget(placeCollectionNodes(workspaceId, move.dragged, move.spot));
    }
}
