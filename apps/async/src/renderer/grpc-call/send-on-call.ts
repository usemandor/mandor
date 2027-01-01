import { settlePendingWrites } from '@mandor/shell';

import { asyncBridge } from '../app/async-bridge.js';
import { reportFailure } from '../features/connections/lib/report-failure.js';
import type { ComposedCall } from './composed-call.js';

type CallPlace = { connectionId: string; workspaceId: string; callId: string };

/** Writes one more message on a call that is alive; a refusal is told on the connection. */
export async function sendOnCall(
    { connectionId, workspaceId, callId }: CallPlace,
    { message, origin, itemPath }: ComposedCall,
): Promise<void> {
    await settlePendingWrites();

    const result = await asyncBridge.ws.callSend({
        connectionId,
        callId,
        workspaceId,
        origin,
        itemPath,
        message,
    });

    if (!result.ok) {
        reportFailure(connectionId, result.error);
    }
}
