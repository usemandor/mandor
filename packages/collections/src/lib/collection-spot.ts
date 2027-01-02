import type { CollectionNode } from '@mandor/schema';
import type { TreeSpot } from '@mandor/shell';

/** Where each kind of node has a place: at the top of the tree, and inside another node. */
const PLACES: Readonly<Record<CollectionNode['kind'], { inside: boolean; top: boolean }>> = {
    collection: { inside: false, top: true },
    // At the top a folder becomes a collection, which is how the disk takes it.
    folder: { inside: true, top: true },
    item: { inside: true, top: false },
};

/**
 * The one shape the collections have, the same the disk holds them to: an item has no place at the
 * top level, and a collection has none inside anything. A spot that breaks it is no spot.
 */
export function spotHoldsShape({ kind }: CollectionNode, { parent }: TreeSpot): boolean {
    return PLACES[kind][parent === '' ? 'top' : 'inside'];
}
