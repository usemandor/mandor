import type { RequestSendRequest } from '@mandor/ipc';
import { sendableItemMark } from '@mandor/schema';
import { settlePendingWrites } from '@mandor/shell';

import { syncBridge } from '../../../app/sync-bridge.js';
import { requestsStore } from '../requests-store.js';
import { liveStore } from './live-store.js';
import { scriptOutputStore } from './script-output-store.js';
import type { SendOutcome } from '../responses.slice.js';
import { sendInputOf, type SendInput } from './send-input.js';

/** The sends still waiting for what was typed to be written: nothing of them has left yet. */
const waiting = new Set<string>();

/** How a send cut before it left ends: the same as one cut on the way. */
export const CUT_SEND: SendOutcome = { error: 'request-aborted', state: 'failed' };

/** Keeps a send that has not left from ever leaving; false once main has it. */
export function holdBack(sendId: string): boolean {
    return waiting.delete(sendId);
}

/**
 * What the send came to. An answer the bridge refuses to parse is a bug of main, not something
 * the user did: it ends the send as an unknown failure instead of leaving it sending for good.
 * Main reads the variables from disk: what was typed a moment ago has to reach it first.
 */
async function outcomeOf(input: RequestSendRequest): Promise<SendOutcome> {
    try {
        await settlePendingWrites();

        if (!waiting.delete(input.sendId)) {
            return CUT_SEND;
        }

        const result = await syncBridge.request.send(input);

        const { query } = input.request;

        if (result.ok) {
            return { query, response: result.value, state: 'done' };
        }

        const { response } = result;
        const failed = {
            error: result.error.code,
            message: result.error.message,
            state: 'failed',
        } as const;

        return response === undefined ? failed : { ...failed, query, response };
    } catch (error) {
        waiting.delete(input.sendId);

        return { error: 'unknown', message: String(error), state: 'failed' };
    }
}

/**
 * Files the answer of a send under the resource, from whatever input the caller built. Main
 * resolves the variables against the active environment of the workspace and answers once. A
 * second send while one is in flight is ignored, because the bar offers abort in its place.
 */
export async function sendWith(resource: string, input: SendInput | null): Promise<void> {
    const state = requestsStore.getState();

    if (input === null || state.sends[resource]?.state === 'sending') {
        return;
    }

    const sendId = crypto.randomUUID();

    state.beginSend(resource, sendId);
    waiting.add(sendId);
    liveStore.getState().expect(sendId);
    // Main tells what the scripts said while the send is still on its way: it is awaited from now.
    scriptOutputStore.getState().expect(sendId, {
        workspaceId: input.workspaceId,
        environmentId: input.environmentId,
        title: `${sendableItemMark(input.request)} ${input.request.name}`,
    });

    const outcome = await outcomeOf({ ...input, sendId });

    requestsStore.getState().finishSend(resource, sendId, outcome);
}

/**
 * Sends the request of a resource as the store holds it, which is as the screen shows it: the
 * last keystrokes still waiting to be written are in it. The answer is filed under the resource.
 */
export async function sendItem(resource: string): Promise<void> {
    await sendWith(resource, sendInputOf(resource));
}

/**
 * Sends with none of the scripts of the request, nor those of the folders above it: the way out
 * of a script that breaks every send. What the other places set before stays where it was. The
 * input is the request of the resource unless the caller built another one, as an example does.
 */
export async function sendWithoutScripts(
    resource: string,
    input: SendInput | null = sendInputOf(resource),
): Promise<void> {
    await sendWith(resource, input === null ? null : { ...input, skipScripts: true });
}
