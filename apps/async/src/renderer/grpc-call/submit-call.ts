import { fireAndForget } from '@mandor/shell';

import { liveOperationsStore } from '../operation-composer/live-operations-store.js';
import { inCallTurn } from './call-turn.js';
import { composedCallOf, type ComposedCall } from './composed-call.js';
import { sendableCallOf } from './live-call-of.js';
import { sendOnCall } from './send-on-call.js';
import { startCall } from './start-call.js';

/** On the call of the method that still takes messages, or on a new one when there is none. */
function sendOrStart(
    connectionId: string,
    workspaceId: string,
    composed: ComposedCall,
): Promise<void> {
    const alive = liveOperationsStore.getState().byConnection[connectionId];
    const call = sendableCallOf(alive, composed.method);

    if (call === undefined) {
        return startCall(connectionId, workspaceId, composed);
    }

    return sendOnCall({ connectionId, workspaceId, callId: call.operationId }, composed);
}

/** What the send of the composer does on a gRPC connection. */
export function submitCall(connectionId: string, workspaceId: string): void {
    const composed = composedCallOf(connectionId);

    fireAndForget(inCallTurn(connectionId, () => sendOrStart(connectionId, workspaceId, composed)));
}

/** Another call of the same method, whatever is already alive. */
export function startAnotherCall(connectionId: string, workspaceId: string): void {
    const composed = composedCallOf(connectionId);

    fireAndForget(inCallTurn(connectionId, () => startCall(connectionId, workspaceId, composed)));
}
