import type { DocNode } from '@mandor/schema';
import { createPinnedOrder, cutPath, fireAndForget, pinsStore, type TreeSpot } from '@mandor/shell';

import { docsStore } from '../docs-store.js';
import { isCopy } from './doc-nodes.js';
import { placeDocs } from './place-docs.js';

/**
 * A folder is pinned by its id and a doc by the name of its file, which are what a rename and a
 * move leave alone. A copy shares the name of another file, so it is not pinned.
 */
export function docPinKey(node: DocNode): string | null {
    return isCopy(node) ? null : cutPath(node.path).key;
}

export const docPins = createPinnedOrder<DocNode>(docPinKey);

/** The docs as the tree draws them right now. */
export function drawnDocs(): readonly DocNode[] {
    return docPins.drawn(docsStore.getState().nodes, pinsStore.getState().drawn.docs);
}

/** Puts lines where they were left on the drawn tree: what the disk takes of that move. */
export function placeDrawnDocs(
    workspaceId: string,
    lines: readonly DocNode[],
    spot: TreeSpot,
): void {
    const moves = docPins.moves(docsStore.getState().nodes, pinsStore.getState().drawn.docs, {
        dragged: lines,
        spot,
    });

    for (const move of moves) {
        fireAndForget(placeDocs(workspaceId, move.dragged, move.spot));
    }
}
