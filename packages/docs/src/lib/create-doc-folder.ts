import { childPath, freeName, newId } from '@mandor/schema';
import { bridge, siblingsIn } from '@mandor/shell';

import { docsStore } from '../docs-store.js';
import { writeDocsAhead } from './doc-list.js';
import { showDocLine } from './show-doc-line.js';

/**
 * Makes an empty folder of docs at once, numbered past the folders beside it, and leaves its row
 * naming it. The window draws the id it is filed under, so the row is the real one from the start.
 */
export async function createDocFolder(
    workspaceId: string,
    name: string,
    parent = '',
): Promise<void> {
    const id = newId();
    const path = childPath(parent, id);
    const beside = siblingsIn(docsStore.getState().nodes, parent);
    const born = freeName(
        name,
        beside.filter((node) => node.kind === 'folder').map((node) => node.title),
    );
    const made = writeDocsAhead(workspaceId, [
        {
            change: {
                kind: 'add',
                parent,
                node: { kind: 'folder', path, title: born, children: [] },
            },
            write: () => bridge.doc.createFolder({ workspaceId, parent, id, name: born }),
        },
    ]);

    showDocLine(workspaceId, path);
    docsStore.getState().nameJustMade(path);

    if (!(await made) && docsStore.getState().renaming === path) {
        docsStore.getState().setRenaming(null);
    }
}
