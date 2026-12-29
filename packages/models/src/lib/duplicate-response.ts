import { bridge, cutPath, originName } from '@mandor/shell';

import { modelsStore } from '../models-store.js';
import { createResponse } from './create-response.js';
import type { ResponseLeaf } from './model-nodes.js';
import { flushResponseWrite } from './pending-response-write.js';
import { answerOfRead } from './response-answer.js';
import { responseResource } from './response-resource.js';

/** Makes a shared response that answers what another answers, beside it, under a free name. */
export async function duplicateResponse(workspaceId: string, node: ResponseLeaf): Promise<void> {
    // What was just typed in it goes with the copy.
    await flushResponseWrite(responseResource(originName(), workspaceId, node.name));

    const result = await bridge.response.read({ workspaceId, name: node.name });

    if (!result.ok) {
        modelsStore.getState().setError(result.error.code);

        return;
    }

    const folder = cutPath(node.path).parent;

    await createResponse(workspaceId, node.name, { folder, answer: answerOfRead(result.value) });
}
