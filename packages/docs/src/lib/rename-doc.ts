import type { DocNode } from '@mandor/schema';
import { bridge } from '@mandor/shell';

import { writeDocsAhead } from './doc-list.js';

/**
 * Gives a doc or a folder another name, on screen at once. Nothing moves on disk, so tabs do not
 * move and nothing closes: they read the new title off the tree. A name disk refuses goes back to
 * the one it was, and the notice keeps what was typed.
 *
 * A name that did not change is not sent: the same word again is nothing to do.
 */
export async function renameDocLine(
    workspaceId: string,
    node: DocNode,
    title: string,
): Promise<void> {
    if (node.title === title) {
        return;
    }

    await writeDocsAhead(workspaceId, [
        {
            change: { kind: 'rename', path: node.path, name: title },
            write: () =>
                'name' in node
                    ? bridge.doc.rename({ workspaceId, name: node.name, title })
                    : bridge.doc.renameFolder({ workspaceId, folder: node.path, name: title }),
        },
    ]);
}
