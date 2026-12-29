import { collectionStore, itemPartsOf } from '@mandor/collections';
import type { CollectionItemExample, CollectionItemNode } from '@mandor/schema';

import { withExample, withExamples } from './shared-calls.js';

/** Draws the examples of the requests as they will be, before disk has taken them. */
export function drawExamples(
    paths: readonly string[],
    examplesOf: (node: CollectionItemNode) => CollectionItemExample[],
): void {
    const { read, setNodes, treeOf } = collectionStore.getState();

    setNodes(withExamples(read, new Set(paths), examplesOf), treeOf ?? undefined);
}

/** Says one example of a request another way, on its row, at once. */
export function drawRow(item: string, key: string, said: Partial<CollectionItemExample>): void {
    const parts = itemPartsOf(item);

    if (parts === null) {
        return;
    }

    drawExamples([parts.path], (node) => withExample(node, key, said));
}
