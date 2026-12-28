import type { Result } from '@mandor/ipc';
import type { ModelNode } from '@mandor/schema';
import { bridge, createLandedRead } from '@mandor/shell';

import { modelsStore } from '../models-store.js';

/** The models on screen are the ones of the open workspace, as they were asked for last. */
const readLanded = createLandedRead();

/** Lists the models of the open workspace, replacing whatever the previous one left behind. */
export function loadModels(workspaceId: string): Promise<Result<ModelNode[]>> {
    return readLanded(
        workspaceId,
        () => bridge.model.list({ workspaceId }),
        (result: Result<ModelNode[]>) => {
            if (result.ok) {
                modelsStore.getState().setTree(result.value);
            }
        },
    );
}
