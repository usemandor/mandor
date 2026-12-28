import type { DocNode } from '@mandor/schema';
import { originName } from '@mandor/shell';

import { docsStore } from '../docs-store.js';

import { closeDocTabs } from './close-doc-tabs.js';
import { deleteDocLines } from './delete-doc.js';
import { docResource } from './doc-resource.js';

/** Whether a line made a moment ago still holds nothing of anybody. */
function isUntouched(workspaceId: string, node: DocNode): boolean {
    if (node.kind === 'folder') {
        return node.children.length === 0;
    }

    const resource = docResource(originName(), workspaceId, node.name);

    return (docsStore.getState().texts[resource] ?? '') === '';
}

/**
 * Escape on the name field. The field of a doc or a folder made a moment ago, with nothing in it,
 * takes the making back: it goes, and so does the tab a doc opened, as if it had never been asked
 * for. Any other field only closes, and the line keeps the name it had.
 */
export async function cancelDocNaming(workspaceId: string, node: DocNode): Promise<void> {
    const store = docsStore.getState();
    const takenBack = store.justMade && isUntouched(workspaceId, node);

    store.setRenaming(null);

    if (!takenBack) {
        return;
    }

    if (node.kind === 'doc') {
        closeDocTabs(docResource(originName(), workspaceId, node.name));
    }

    await deleteDocLines(workspaceId, [node]);
}
