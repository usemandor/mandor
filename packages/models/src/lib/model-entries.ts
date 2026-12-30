import type { ModelNode } from '@mandor/schema';
import { isCopy, type SearchEntry } from '@mandor/shell';

import { isModelLeaf } from './model-nodes.js';
import { modelResource } from './model-resource.js';

/** The searchable envelope of the models: one entry per model, in order, under its folders. */
export function modelEntries(
    nodes: readonly ModelNode[],
    origin: string,
    workspaceId: string,
    trail: readonly string[] = [],
): SearchEntry[] {
    return nodes.flatMap((node) => {
        if (node.kind === 'folder') {
            return modelEntries(node.children, origin, workspaceId, [...trail, node.title]);
        }

        if (!isModelLeaf(node) || isCopy(node)) {
            return [];
        }

        return {
            name: node.name,
            resource: modelResource(origin, workspaceId, node.name),
            source: 'model' as const,
            tags: [],
            trail: trail.join(' / '),
        };
    });
}
