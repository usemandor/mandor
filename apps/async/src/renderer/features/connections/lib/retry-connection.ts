import { asyncBridge } from '../../../app/async-bridge.js';

import { reportFailure } from './report-failure.js';

/** Cancels the wait of a pending reconnect and opens again now. A refusal is a line of the timeline. */
export async function retryConnectionNow(connectionId: string): Promise<void> {
    const result = await asyncBridge.ws.retryNow({ connectionId });

    if (!result.ok) {
        reportFailure(connectionId, result.error);
    }
}
