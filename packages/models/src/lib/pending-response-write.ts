import type { ErrorCode } from '@mandor/ipc';
import type { ResourceUri } from '@mandor/schema';
import { bridge, createHeldWrites } from '@mandor/shell';

import { modelsStore } from '../models-store.js';
import { modelLanded } from './model-landing.js';
import { wholeAnswer, type ResponseAnswer } from './response-answer.js';
import { responseNameOf, responseWorkspaceOf } from './response-resource.js';
import { takeReadTurn } from './take-read-turn.js';

const WRITES = createHeldWrites<ResourceUri, ResponseAnswer>({
    write: async (resource, answer) => {
        await modelLanded(resource);

        return bridge.response.write({
            workspaceId: responseWorkspaceOf(resource),
            name: responseNameOf(resource),
            ...wholeAnswer(answer),
        });
    },
    shown: (resource) => modelsStore.getState().answers[resource],
});

/** Puts a change of a shared response on disk once the typing stops; the window has it at once. */
export function scheduleResponseWrite(
    resource: ResourceUri,
    answer: ResponseAnswer,
    onFailure: (code: ErrorCode) => void,
): void {
    takeReadTurn(resource);
    modelsStore.getState().setAnswer(resource, answer);
    WRITES.schedule(resource, answer, onFailure);
}

/** Sends the write still waiting now; answers what was typed when disk did not take it. */
export function flushResponseWrite(resource: ResourceUri): Promise<ResponseAnswer | null> {
    return WRITES.flush(resource);
}

/** Drops a write that has not gone out: there is no file left to take it. */
export function cancelResponseWrite(resource: ResourceUri): void {
    WRITES.cancel(resource);
}

/** Drops what is still to be written for a change that may be refused; answers how to undo that. */
export function holdResponseWrite(resource: ResourceUri): () => void {
    return WRITES.hold(resource);
}
