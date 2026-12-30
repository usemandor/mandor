import type { Result } from '@mandor/ipc';
import type { ModelNode } from '@mandor/schema';
import { bridge, createLandedRead, landFiledTree } from '@mandor/shell';

import { modelsStore } from '../models-store.js';
import { isModelLeaf } from './model-nodes.js';
import { responsesListed } from './response-listing.js';

/** The shared responses are filed with the models; a window with no tab for them lists none. */
function withoutResponses(nodes: readonly ModelNode[]): ModelNode[] {
    return nodes.flatMap((node): ModelNode[] => {
        if (node.kind === 'folder') {
            return [{ ...node, children: withoutResponses(node.children) }];
        }

        return [node].filter(isModelLeaf);
    });
}

/** The models on screen are the ones of the open workspace, as they were asked for last. */
const readLanded = createLandedRead();

/** Lists the models of the open workspace, replacing whatever the previous one left behind. */
export function loadModels(workspaceId: string): Promise<Result<ModelNode[]>> {
    return readLanded(
        workspaceId,
        () => bridge.model.list({ workspaceId }),
        (result: Result<ModelNode[]>) => {
            if (result.ok) {
                const listed = responsesListed() ? result.value : withoutResponses(result.value);

                landFiledTree({ area: 'models', store: modelsStore }, workspaceId, listed);
            }
        },
    );
}
