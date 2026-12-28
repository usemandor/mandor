import type { ModelNode } from '@mandor/schema';

import { modelNamed } from './model-nodes.js';
import { modelNameOf, modelWorkspaceOf } from './model-resource.js';

/** The line of the tree that shows a resource, when it is a model this workspace lists. */
export function modelLineOf(
    nodes: readonly ModelNode[],
    resource: string | null,
    workspaceId: string,
): string | null {
    if (resource === null || modelWorkspaceOf(resource) !== workspaceId) {
        return null;
    }

    return modelNamed(nodes, modelNameOf(resource))?.path ?? null;
}
