import type { SubscriptionFailure } from '../client/subscription-failure.js';

/** Why something asked of a STOMP server was not done, or is not known to have been. */
export class StompCommandError extends Error {
    constructor(
        readonly reason: SubscriptionFailure,
        message: string,
    ) {
        super(message);
        this.name = 'StompCommandError';
    }
}
