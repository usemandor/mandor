import { useTreeMoveKeys } from '@mandor/shell';
import type { RefObject } from 'react';

import { drawnCollections, placeDrawnNodes } from '../lib/collection-pins.js';
import { spotHoldsShape } from '../lib/collection-spot.js';

/** Alt and the arrows move the focused node of the collections, inside its one shape. */
export function useCollectionSteps(workspaceId: string, tree: RefObject<HTMLElement | null>): void {
    useTreeMoveKeys(tree, {
        nodes: drawnCollections,
        allows: spotHoldsShape,
        place: (node, spot) => {
            placeDrawnNodes(workspaceId, [node], spot);
        },
    });
}
