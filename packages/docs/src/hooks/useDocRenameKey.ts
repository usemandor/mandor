import { useTreeRenameKey } from '@mandor/shell';
import type { RefObject } from 'react';

import { docsStore } from '../docs-store.js';
import { isCopyAt } from '../lib/doc-nodes.js';

/** F2 on the tree of the docs opens the name field of the focused row. */
export function useDocRenameKey(tree: RefObject<HTMLElement | null>): void {
    useTreeRenameKey(tree, (path) => {
        const { nodes, setRenaming } = docsStore.getState();

        if (!isCopyAt(nodes, path)) {
            setRenaming(path);
        }
    });
}
