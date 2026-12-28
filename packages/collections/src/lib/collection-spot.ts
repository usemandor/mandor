import type { CollectionNode } from '@mandor/schema';
import type { TreeSpot } from '@mandor/shell';

/**
 * The one shape the collection has: the top level holds collections, so an item has no place
 * beside them and a collection has no place inside a folder. A spot that breaks it is no spot.
 */
export function spotHoldsShape(node: CollectionNode, spot: TreeSpot): boolean {
    return (node.kind === 'item') === (spot.parent !== '');
}
