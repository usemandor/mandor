import type { DocNode } from '@mandor/schema';
import { cutPath, isCopy } from '@mandor/shell';

/**
 * A folder is pinned by its id and a doc by the name of its file, which are what a rename and a
 * move leave alone. A copy shares the name of another file, so it is not pinned.
 */
export function docPinKey(node: DocNode): string | null {
    return isCopy(node) ? null : cutPath(node.path).key;
}
