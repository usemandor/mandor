import { useFollowedResource } from '@mandor/shell';
import { useEffect } from 'react';
import { useStore } from 'zustand';

import { docsStore } from '../docs-store.js';
import { docLineOf } from '../lib/doc-line-of.js';
import { showDocLine } from '../lib/show-doc-line.js';

/**
 * The line of the doc of the tab in front. Each time another comes forward its folders open and
 * it is the one taken; what the user takes afterwards stays taken, and so does a move of it.
 */
export function useFollowedDocLine(workspaceId: string): string | null {
    const resource = useFollowedResource();
    const listed = useStore(docsStore, (state) => state.listed);
    const line = useStore(docsStore, (state) => docLineOf(state.nodes, resource, workspaceId));

    useEffect(() => {
        const { nodes } = docsStore.getState();
        const spot = docLineOf(nodes, resource, workspaceId);

        if (spot !== null) {
            showDocLine(workspaceId, spot);
        }
    }, [resource, workspaceId, listed]);

    return line;
}
