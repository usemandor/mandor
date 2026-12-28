import { useEffect } from 'react';
import { useStore } from 'zustand';

import { useShellStore } from '../hooks/useShellStore.js';
import type { FiledView } from './filed-view.js';

/** The line a tab asked the lateral to show: what hides it opens and it is taken. */
export function useRevealedFiledLine<N>(view: FiledView<N>, workspaceId: string): string | null {
    const { lineOf, tree } = view;
    const revealing = useShellStore((state) => state.revealing);
    const line = useStore(tree.store, (state) => lineOf(state.nodes, revealing, workspaceId));

    useEffect(() => {
        if (line !== null) {
            tree.showLine(workspaceId, line);
        }
    }, [line, workspaceId, tree]);

    return line;
}
