import type { ErrorCode } from '@mandor/ipc';
import type { ResourceUri } from '@mandor/schema';
import { bridge, createHeldWrites } from '@mandor/shell';

import { modelsStore } from '../models-store.js';
import type { ModelText } from '../models.slice.js';
import { modelLanded } from './model-landing.js';
import { modelNameOf, modelWorkspaceOf } from './model-resource.js';
import { takeReadTurn } from './take-read-turn.js';

const WRITES = createHeldWrites<ResourceUri, ModelText>({
    write: async (resource, text) => {
        await modelLanded(resource);

        return bridge.model.write({
            workspaceId: modelWorkspaceOf(resource),
            name: modelNameOf(resource),
            ...text,
        });
    },
    shown: (resource) => modelsStore.getState().texts[resource],
});

/**
 * Puts a change on disk once the typing stops. What was typed reaches the store first, and the
 * schemas by name with it: whatever else reads them judges by what is on screen.
 */
export function scheduleModelWrite(
    resource: ResourceUri,
    text: ModelText,
    onFailure: (code: ErrorCode) => void,
): void {
    const store = modelsStore.getState();

    takeReadTurn(resource);
    store.setText(resource, text);
    store.setSchema(modelWorkspaceOf(resource), modelNameOf(resource), text.schema);
    WRITES.schedule(resource, text, onFailure);
}

/**
 * Sends the write still waiting for the typing to stop now. Answers with what was typed when disk
 * did not take it, and `null` when the file can be read.
 */
export function flushModelWrite(resource: ResourceUri): Promise<ModelText | null> {
    return WRITES.flush(resource);
}

/** Drops a write that has not gone out: there is no file left to take it. */
export function cancelModelWrite(resource: ResourceUri): void {
    WRITES.cancel(resource);
}

/** Drops what is still to be written for a change that may be refused; answers how to undo that. */
export function holdModelWrite(resource: ResourceUri): () => void {
    return WRITES.hold(resource);
}
