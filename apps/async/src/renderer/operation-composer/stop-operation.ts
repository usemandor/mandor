import { asyncBridge } from '../app/async-bridge.js';
import { reportFailure } from '../features/connections/lib/report-failure.js';
import { liveOperationsStore } from './live-operations-store.js';

/**
 * Stops one operation alive on a connection: main tells the server, which answers with the end
 * of it. It leaves the list at once — the person asked, and waiting for the server to confirm
 * would leave a stopped operation looking alive.
 */
export async function stopOperation(connectionId: string, operationId: string): Promise<void> {
    liveOperationsStore.getState().end(connectionId, operationId);

    const result = await asyncBridge.ws.operationStop({ connectionId, operationId });

    if (!result.ok) {
        reportFailure(connectionId, result.error);
    }
}
