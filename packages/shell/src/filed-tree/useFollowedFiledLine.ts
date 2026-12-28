import { useEffect } from 'react';
import { useStore } from 'zustand';

import { useFollowedResource } from '../hooks/useFollowedResource.js';
import type { FiledView } from './filed-view.js';

/**
 * The line of the resource of the tab in front. Each time another comes forward its folders open
 * and it is the one taken; what the user takes afterwards stays taken, and so does a move of it.
 */
export function useFollowedFiledLine<N>(view: FiledView<N>, workspaceId: string): string | null {
    const { lineOf, tree } = view;
    const resource = useFollowedResource();
    const listed = useStore(tree.store, (state) => state.listed);
    const line = useStore(tree.store, (state) => lineOf(state.nodes, resource, workspaceId));

    useEffect(() => {
        const spot = lineOf(tree.store.getState().nodes, resource, workspaceId);

        if (spot !== null) {
            tree.showLine(workspaceId, spot);
        }
    }, [resource, workspaceId, listed, lineOf, tree]);

    return line;
}
