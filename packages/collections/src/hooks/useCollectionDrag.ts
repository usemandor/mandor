import type { CollectionNode } from '@mandor/schema';
import {
    actedPaths,
    fireAndForget,
    originName,
    useTreeRowDrag,
    type RowDropMark,
    type TreeRowDrag,
} from '@mandor/shell';

import { collectionStore } from '../collection-store.js';
import { itemLeaf } from '../item-leaf-registry.js';
import { spotHoldsShape } from '../lib/collection-spot.js';
import { carriedExampleIn, takesExample } from '../lib/example-drop.js';
import { itemResource } from '../lib/item-resource.js';
import { drawnCollections, placeDrawnNodes } from '../lib/collection-pins.js';

/** What the drags of this tree are tagged with. */
const COLLECTIONS_DRAG = 'collections';

type Options = Pick<TreeRowDrag<CollectionNode>, 'level' | 'mode' | 'node'> & {
    workspaceId: string;
};

function landExample(data: Record<string | symbol, unknown>, options: Options): void {
    const carried = carriedExampleIn(data);

    if (carried === null) {
        return;
    }

    const target = itemResource(originName(), options.workspaceId, options.node.path);
    const moved = itemLeaf(carried.itemKind)?.examples?.move(carried.resource, target);

    fireAndForget(moved ?? Promise.resolve());
}

/** A row of the collections as something to take and to drop on: nodes and examples. */
export function useCollectionDrag(
    element: HTMLElement | null,
    options: Options,
): RowDropMark | null {
    const { level, mode, node, workspaceId } = options;

    return useTreeRowDrag(element, {
        tree: COLLECTIONS_DRAG,
        level,
        mode,
        node,
        nodes: drawnCollections,
        taken: () => actedPaths(collectionStore.getState().selected, node.path),
        allows: spotHoldsShape,
        place: (dragged, spot) => {
            placeDrawnNodes(workspaceId, dragged, spot);
        },
        foreign: {
            takes: (data) => takesExample(carriedExampleIn(data), node),
            land: (data) => {
                landExample(data, options);
            },
        },
    });
}
