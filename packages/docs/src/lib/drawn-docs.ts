import { docsOfTree, type DocNode, type FiledDoc } from '@mandor/schema';
import { drawnChanges, shellStore, type PendingOf } from '@mandor/shell';

import type { DocChange } from '../docs.slice.js';
import { applyDocChange } from './doc-changes.js';

/** The tree on screen — the one of the disk with what waits for main done on it — and its docs. */
export function drawnDocs(
    onDisk: DocNode[],
    pending: readonly PendingOf<DocChange>[],
): { nodes: DocNode[]; docs: FiledDoc[] } {
    const open = shellStore.getState().activeWorkspaceId;
    const nodes = drawnChanges(onDisk, open, pending, applyDocChange);

    return { nodes, docs: docsOfTree(nodes) };
}
