import type { SyncResponse } from '../response/sync-response.js';
import type { SyncSendReason } from './sync-send-reason.js';

/**
 * A send that did not end well. Carries the reason from the closed list so the caller can name it
 * to the user instead of paraphrasing an undici or system error.
 */
export class SyncSendError extends Error {
    /** What arrived of the response, when its head did: the body is only its start. */
    response?: SyncResponse;

    constructor(
        readonly reason: SyncSendReason,
        message?: string,
    ) {
        super(message ?? `request failed: ${reason}`);
        this.name = 'SyncSendError';
    }
}
