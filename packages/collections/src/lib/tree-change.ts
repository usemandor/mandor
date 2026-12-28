import { type CollectionNode, collectionPlace } from '@mandor/schema';
import { applyChange, type TreeChange as Change, type TreeWords } from '@mandor/shell';

export type TreeChange = Change<CollectionNode>;

/** A collection is renamed by its name, and is a collection at the top and a folder under it. */
const WORDS: TreeWords<CollectionNode> = {
    named: (node, name) => (node.name === name ? node : { ...node, name }),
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
