import { type CollectionNode, collectionPlace } from '@mandor/schema';
import { applyChange, type TreeChange as Change, type TreeWords } from '@mandor/shell';

export type TreeChange = Change<CollectionNode>;

type Arrival = (siblings: readonly CollectionNode[]) => number;

function last(siblings: readonly CollectionNode[]): number {
    return siblings.length;
}

/** Under the last collection or folder of the level and, with none, above the items. */
function underGroups(siblings: readonly CollectionNode[]): number {
    return siblings.findLastIndex((each) => 'children' in each) + 1;
}

/** Where a new node of each kind goes among its siblings, as the disk files it. */
const ARRIVALS: Record<CollectionNode['kind'], Arrival> = {
    item: last,
    folder: underGroups,
    collection: underGroups,
};

/** A collection is renamed by its name, and is a collection at the top and a folder under it. */
const WORDS: TreeWords<CollectionNode> = {
    named: (node, name) => (node.name === name ? node : { ...node, name }),
    arrival: (siblings, node) => ARRIVALS[node.kind](siblings),
    filed: (node) => {
        if (node.kind === 'item') {
            return node;
        }

        return {
            ...node,
            kind: collectionPlace(node.path).parent === '' ? 'collection' : 'folder',
        };
    },
};

export function applyTreeChange(nodes: CollectionNode[], change: TreeChange): CollectionNode[] {
    return applyChange(nodes, change, WORDS);
}
