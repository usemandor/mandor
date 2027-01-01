import { asyncBridge } from '../app/async-bridge.js';
import { reportFailure } from '../features/connections/lib/report-failure.js';
import { liveOperationsStore } from './live-operations-store.js';

/**
 * A gRPC call is cancelled and stays listed until its end arrives, which says it was cancelled. A
 * GraphQL operation leaves the list at once: the person asked, and waiting for the server to
 * confirm would leave a stopped operation looking alive.
 */
function askToStop(connectionId: string, operationId: string) {
    const live = liveOperationsStore
        .getState()
        .byConnection[connectionId]?.find((each) => each.operationId === operationId);

    if (live?.call !== undefined) {
        return asyncBridge.ws.callCancel({ connectionId, callId: operationId });
    }

    liveOperationsStore.getState().end(connectionId, operationId);

    return asyncBridge.ws.operationStop({ connectionId, operationId });
}

/**
 * Stops one operation alive on a connection: main tells the server, which ends it. A call main has
 * nothing to cancel of, because it never started or is over, leaves the list and says nothing.
 */
export async function stopOperation(connectionId: string, operationId: string): Promise<void> {
    const result = await askToStop(connectionId, operationId);

    if (result.ok) {
        return;
    }

    if (result.error.code === 'grpc-call-ended') {
        liveOperationsStore.getState().end(connectionId, operationId);

        return;
    }

    reportFailure(connectionId, result.error);
}
