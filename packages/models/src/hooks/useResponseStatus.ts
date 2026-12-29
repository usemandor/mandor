import { useStore } from 'zustand';

import { responseNamed } from '../lib/model-nodes.js';
import { responseNameOf } from '../lib/response-resource.js';
import { modelsStore } from '../models-store.js';

/** The code the shared response of a tab answers, the one being written before the listed one. */
export function useResponseStatus(resource: string): string | undefined {
    return useStore(
        modelsStore,
        (state) =>
            state.answers[resource]?.status ??
            responseNamed(state.nodes, responseNameOf(resource))?.status,
    );
}
