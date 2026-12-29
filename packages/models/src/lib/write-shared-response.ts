import type { ErrorCode } from '@mandor/ipc';
import { bridge, originName } from '@mandor/shell';

import { modelsStore } from '../models-store.js';
import { flushResponseWrite } from './pending-response-write.js';
import { tidyAnswer, wholeAnswer, type ResponseAnswer } from './response-answer.js';
import { responseResource } from './response-resource.js';

/**
 * Writes on a shared response what was saved from a request that calls it, and says so. Answers
 * why disk refused it, or nothing.
 */
export async function writeSharedResponse(
    workspaceId: string,
    name: string,
    answer: ResponseAnswer,
): Promise<ErrorCode | null> {
    const resource = responseResource(originName(), workspaceId, name);

    // What was typed in its tab goes first, so the later write is the one that stays.
    await flushResponseWrite(resource);

    const result = await bridge.response.write({ workspaceId, name, ...wholeAnswer(answer) });

    if (!result.ok) {
        return result.error.code;
    }

    const store = modelsStore.getState();

    if (store.answers[resource] !== undefined) {
        store.setAnswer(resource, tidyAnswer(answer));
    }

    store.setNotice({ kind: 'written', name });

    return null;
}
