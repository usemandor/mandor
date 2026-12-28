import { openResourceTab, originName } from '@mandor/shell';

import { docResource } from './doc-resource.js';

/**
 * How a doc is asked for. `aside` puts it in the group beside; `preview` only looks at it, in the
 * tab the group keeps for a look, which the next look replaces. A doc asked for aside is kept.
 */
type OpenDocOptions = { aside?: boolean; preview?: boolean };

/**
 * Shows a doc in the centre. A file is one tab: asked for again it is the tab it already has
 * that comes forward, wherever in the window that tab is sitting, because the second tab on one
 * file is the same text twice with two scroll positions, and closing the wrong one is a thing
 * the reader then has to notice. Reading a doc beside what it describes is the split, not a
 * second copy of the doc.
 */
export function openDoc(workspaceId: string, name: string, options: OpenDocOptions = {}): void {
    const resource = docResource(originName(), workspaceId, name);

    openResourceTab({ ...options, kind: 'doc', resource });
}
