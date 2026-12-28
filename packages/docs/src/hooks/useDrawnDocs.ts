import type { DocNode } from '@mandor/schema';
import { usePinnedKeys } from '@mandor/shell';
import { useStore } from 'zustand';

import { docsStore } from '../docs-store.js';
import { docPins } from '../lib/doc-pins.js';

/** The docs with what is pinned on top of each level: the order every part of the tree reads. */
export function useDrawnDocs(): readonly DocNode[] {
    const nodes = useStore(docsStore, (state) => state.nodes);

    return docPins.drawn(nodes, usePinnedKeys('docs'));
}
