import type { CollectionNode } from '@mandor/schema';
import { usePinnedKeys } from '@mandor/shell';
import { useStore } from 'zustand';

import { collectionStore } from '../collection-store.js';
import { collectionPins } from '../lib/collection-pins.js';

/** The collections with what is pinned on top: the order every part of the tree reads. */
export function useDrawnCollections(): readonly CollectionNode[] {
    const nodes = useStore(collectionStore, (state) => state.nodes);

    return collectionPins.drawn(nodes, usePinnedKeys('collections'));
}
