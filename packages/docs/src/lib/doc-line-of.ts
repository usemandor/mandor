import type { DocNode } from '@mandor/schema';

import { docPathOf } from './doc-nodes.js';
import { docNameOf, docWorkspaceOf } from './doc-resource.js';

/** The line of the tree that shows a resource, when it is a doc this workspace lists. */
export function docLineOf(
    nodes: readonly DocNode[],
    resource: string | null,
    workspaceId: string,
): string | null {
    if (resource === null || docWorkspaceOf(resource) !== workspaceId) {
        return null;
    }

    return docPathOf(nodes, docNameOf(resource));
}
