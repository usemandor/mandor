import { useShellStore } from '@mandor/shell';
import { useEffect } from 'react';
import { useStore } from 'zustand';

import { docsStore } from '../docs-store.js';
import { docLineOf } from '../lib/doc-line-of.js';
import { showDocLine } from '../lib/show-doc-line.js';

/** The line of the doc a tab asked the lateral to show: what hides it opens and it is taken. */
export function useRevealedDocLine(workspaceId: string): string | null {
    const revealing = useShellStore((state) => state.revealing);
    const line = useStore(docsStore, (state) => docLineOf(state.nodes, revealing, workspaceId));

    useEffect(() => {
        if (line !== null) {
            showDocLine(workspaceId, line);
        }
    }, [line, workspaceId]);

    return line;
}
