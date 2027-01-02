import { fireAndForget } from '@mandor/shell';

import { asyncBridge } from '../app/async-bridge.js';
import { reportFailure } from '../features/connections/lib/report-failure.js';
import { liveOperationsStore } from '../operation-composer/live-operations-store.js';
import { inCallTurn } from './call-turn.js';

/**
 * The call stops taking sends when its turn comes, so a message asked just before still goes on
 * it and one asked after starts another.
 */
async function tell(connectionId: string, callId: string): Promise<void> {
    liveOperationsStore.getState().update(connectionId, callId, { sending: false });

    const result = await asyncBridge.ws.callEnd({ connectionId, callId });

    if (!result.ok) {
        reportFailure(connectionId, result.error);
    }
}

/** Says no more messages go on a call, after those already asked to be sent. */
export function endSending(connectionId: string, callId: string): void {
    fireAndForget(inCallTurn(connectionId, () => tell(connectionId, callId)));
}
