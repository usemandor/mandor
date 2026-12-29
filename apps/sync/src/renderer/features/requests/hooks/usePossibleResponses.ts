import { itemPartsOf } from '@mandor/collections';
import { useFolderChain } from '@mandor/env';
import { itemParentOf, type ResponseExample } from '@mandor/schema';
import { useMemo } from 'react';
import { useStore } from 'zustand';

import { possibleResponses, type PossibleResponse } from '../lib/possible-responses.js';
import { requestsStore } from '../requests-store.js';

const NONE: readonly ResponseExample[] = [];

/** Everything the request may get, its own and what the levels above hand down. */
export function usePossibleResponses(resource: string): PossibleResponse[] {
    // Read, never loaded: the panel this half stands beside is who reads the request.
    const request = useStore(requestsStore, (state) => state.requests[resource]);
    const parts = itemPartsOf(resource);
    const chain = useFolderChain(parts?.workspaceId ?? null, itemParentOf(parts?.path ?? null));
    const examples = request?.examples ?? NONE;
    const notInheritedResponses = request?.notInheritedResponses;

    return useMemo(
        () => possibleResponses(chain, { examples, notInheritedResponses }),
        [chain, examples, notInheritedResponses],
    );
}
