import type { Result } from '@mandor/ipc';
import type { ResourceUri } from '@mandor/schema';
import { bridge, shellStore } from '@mandor/shell';

import { modelsStore } from '../models-store.js';
import { modelLanded } from './model-landing.js';
import { flushResponseWrite } from './pending-response-write.js';
import { answerOfRead, type ResponseAnswer } from './response-answer.js';
import { responseNameOf, responseWorkspaceOf } from './response-resource.js';
import { takeReadTurn } from './take-read-turn.js';

async function readAnswer(resource: ResourceUri): Promise<Result<ResponseAnswer>> {
    await modelLanded(resource);

    const result = await bridge.response.read({
        workspaceId: responseWorkspaceOf(resource),
        name: responseNameOf(resource),
    });

    if (!result.ok) {
        return result;
    }

    return { ok: true, value: answerOfRead(result.value) };
}

/**
 * Brings one shared response into the store, or again when its file changed under the window. A
 * write still waiting goes first, and if disk refuses it, what was typed stays on screen.
 */
export async function loadResponse(resource: ResourceUri): Promise<void> {
    // The tab of a deleted response stays, struck through: there is no file to read.
    if (shellStore.getState().resources[resource]?.missing === true) {
        return;
    }

    const latest = takeReadTurn(resource);

    if ((await flushResponseWrite(resource)) !== null) {
        return;
    }

    const read = await readAnswer(resource);

    if (!latest()) {
        return;
    }

    if (!read.ok) {
        modelsStore.getState().setError(read.error.code);

        return;
    }

    modelsStore.getState().setAnswer(resource, read.value);
}
