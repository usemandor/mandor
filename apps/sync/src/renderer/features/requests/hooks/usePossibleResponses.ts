import type { ResponseExample } from '@mandor/schema';
import { useMemo } from 'react';
import { useStore } from 'zustand';

import { possibleResponses, type PossibleResponse } from '../lib/possible-responses.js';
import { requestsStore } from '../requests-store.js';

const NONE: readonly ResponseExample[] = [];

/** Everything the request may get. */
export function usePossibleResponses(resource: string): PossibleResponse[] {
    // Read, never loaded: the panel this half stands beside is who reads the request.
    const examples = useStore(requestsStore, (state) => state.requests[resource]?.examples ?? NONE);

    return useMemo(() => possibleResponses(examples), [examples]);
}
