import { useTreeMoveKeys } from '@mandor/shell';
import type { RefObject } from 'react';

import { drawnDocs, placeDrawnDocs } from '../lib/doc-pins.js';

/** Alt and the arrows move the focused line of the docs. */
export function useDocSteps(workspaceId: string, tree: RefObject<HTMLElement | null>): void {
    useTreeMoveKeys(tree, {
        nodes: drawnDocs,
        place: (node, spot) => {
            placeDrawnDocs(workspaceId, [node], spot);
        },
    });
}
