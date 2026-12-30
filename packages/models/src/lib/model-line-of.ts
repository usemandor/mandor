import type { ModelNode } from '@mandor/schema';

import { modelNamed, responseNamed } from './model-nodes.js';
import { modelNameOf, modelWorkspaceOf } from './model-resource.js';
import { responseNameOf, responseWorkspaceOf } from './response-resource.js';

/** The line of the tree that shows a resource, when it is a component this workspace lists. */
export function modelLineOf(
    nodes: readonly ModelNode[],
    resource: string | null,
    workspaceId: string,
): string | null {
    if (resource === null) {
        return null;
    }

    if (modelWorkspaceOf(resource) === workspaceId) {
        return modelNamed(nodes, modelNameOf(resource))?.path ?? null;
    }

    if (responseWorkspaceOf(resource) === workspaceId) {
        return responseNamed(nodes, responseNameOf(resource))?.path ?? null;
    }

    return null;
}
