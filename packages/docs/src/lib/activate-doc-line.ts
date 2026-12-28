import type { RowActivation } from '@mandor/ui';

import { docsStore } from '../docs-store.js';
import type { DocLine } from './doc-lines.js';
import { isCopy } from './doc-nodes.js';
import { openDoc } from './open-doc.js';

/**
 * A plain press on a line: a folder opens or closes, a doc opens its tab, beside with Alt. A
 * single click only looks at it; a double click or Enter keeps its tab. A copy opens nothing: its
 * name reads the other file, and its row says so.
 */
export function activateDocLine(
    workspaceId: string,
    line: DocLine,
    activation: RowActivation,
): void {
    if (line.node.kind === 'folder') {
        docsStore.getState().fold(workspaceId, line.node.path, line.expanded === true);

        return;
    }

    if (isCopy(line.node)) {
        return;
    }

    openDoc(workspaceId, line.node.name, { aside: activation.altKey, preview: !activation.keep });
}
