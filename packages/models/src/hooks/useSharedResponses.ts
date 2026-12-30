import { isCopy } from '@mandor/shell';
import { useMemo } from 'react';
import { useStore } from 'zustand';

import { responsesWithin, type ResponseLeaf } from '../lib/model-nodes.js';
import { modelsStore } from '../models-store.js';

/** The shared responses of the open workspace, in the order the tree lists them. */
export function useSharedResponses(): ResponseLeaf[] {
    const nodes = useStore(modelsStore, (state) => state.nodes);

    return useMemo(
        () => nodes.flatMap(responsesWithin).filter((response) => !isCopy(response)),
        [nodes],
    );
}
