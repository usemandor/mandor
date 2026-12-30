import type { ResourceUri } from '@mandor/schema';
import { openResourceTab } from '@mandor/shell';

/**
 * A second view of a file already open: the same resource read instead of written. It lands in
 * the group that asked for it, and moving it next to its editor is the shell's `Mover al lado`,
 * which already knows how to do that for any tab. Asked for twice it is the page already open
 * that comes forward, the way the document itself is one tab.
 */
export function openDocPreview(resource: ResourceUri): void {
    openResourceTab({ kind: 'doc-preview', resource });
}
