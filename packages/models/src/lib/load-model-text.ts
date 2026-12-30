import type { Result } from '@mandor/ipc';
import type { ResourceUri } from '@mandor/schema';
import { bridge, shellStore } from '@mandor/shell';

import { modelsStore } from '../models-store.js';
import type { ModelText } from '../models.slice.js';
import { modelLanded } from './model-landing.js';
import { modelNameOf, modelWorkspaceOf } from './model-resource.js';
import { flushModelWrite } from './pending-model-write.js';
import { takeReadTurn } from './take-read-turn.js';

async function readModel(resource: ResourceUri): Promise<Result<ModelText>> {
    await modelLanded(resource);

    const result = await bridge.model.read({
        workspaceId: modelWorkspaceOf(resource),
        name: modelNameOf(resource),
    });

    if (!result.ok) {
        return result;
    }

    const { description = '', schema } = result.value;

    return { ok: true, value: { description, schema } };
}

/**
 * Brings the text of one model into the store, once: a second tab on it waits for this read. A
 * write still waiting goes first, and if disk refuses it, what was typed is shown.
 */
export async function loadModelText(resource: ResourceUri): Promise<void> {
    // The tab of a deleted model stays, struck through: there is no file to read.
    if (shellStore.getState().resources[resource]?.missing === true) {
        return;
    }

    if (!modelsStore.getState().beginRead(resource)) {
        return;
    }

    try {
        const typed = await flushModelWrite(resource);
        const read =
            typed === null ? await readModel(resource) : { ok: true as const, value: typed };

        if (!read.ok) {
            modelsStore.getState().setError(read.error.code);

            return;
        }

        modelsStore.getState().setText(resource, read.value);
    } finally {
        modelsStore.getState().endRead(resource);
    }
}

/**
 * Reads a model again because its file changed on disk without the window. What was typed goes
 * first, so the text that comes back has both changes in it.
 */
export async function reloadModelText(resource: ResourceUri): Promise<void> {
    const latest = takeReadTurn(resource);

    if ((await flushModelWrite(resource)) !== null) {
        return;
    }

    const result = await readModel(resource);

    if (result.ok && latest()) {
        modelsStore.getState().setText(resource, result.value);
    }
}
