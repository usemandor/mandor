import { bridge, cutPath } from '@mandor/shell';

import { modelsStore } from '../models-store.js';
import { createModel } from './create-model.js';
import type { ModelLeaf } from './model-nodes.js';

/** Makes a model that says what another says, beside it, under the next free name. */
export async function duplicateModel(workspaceId: string, node: ModelLeaf): Promise<void> {
    const result = await bridge.model.read({ workspaceId, name: node.name });

    if (!result.ok) {
        modelsStore.getState().setError(result.error.code);

        return;
    }

    const { description = '', schema } = result.value;

    await createModel(workspaceId, node.name, {
        folder: cutPath(node.path).parent,
        text: { description, schema },
    });
}
