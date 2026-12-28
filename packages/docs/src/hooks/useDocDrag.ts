import type { DocNode } from '@mandor/schema';
import { actedPaths, useTreeRowDrag, type RowDropMark, type TreeRowDrag } from '@mandor/shell';

import { docsStore } from '../docs-store.js';
import { drawnDocs, placeDrawnDocs } from '../lib/doc-pins.js';

/** What the drags of this tree are tagged with. */
const DOCS_DRAG = 'docs';

type Options = Pick<TreeRowDrag<DocNode>, 'level' | 'mode' | 'node'> & { workspaceId: string };

/** A row of the docs as something to take and to drop on. */
export function useDocDrag(element: HTMLElement | null, options: Options): RowDropMark | null {
    const { level, mode, node, workspaceId } = options;

    return useTreeRowDrag<DocNode>(element, {
        tree: DOCS_DRAG,
        level,
        mode,
        node,
        nodes: drawnDocs,
        taken: () => actedPaths(docsStore.getState().selected, node.path),
        place: (dragged, spot) => {
            placeDrawnDocs(workspaceId, dragged, spot);
        },
    });
}
