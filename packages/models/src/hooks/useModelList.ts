import type { ModelNode } from '@mandor/schema';
import { useStore } from 'zustand';

import { modelsStore } from '../models-store.js';

/** The models of the open workspace with their folders, in the order the sidebar shows them. */
export function useModelList(): readonly ModelNode[] {
    return useStore(modelsStore, (state) => state.nodes);
}
