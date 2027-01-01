import type { SubscriptionFailure } from './subscription-failure.js';

/** A subscription, or its end, that the broker does not have as asked. */
export class SubscriptionError extends Error {
    constructor(
        readonly reason: SubscriptionFailure,
        message: string,
        /** The code of the broker's answer, when it gave one. */
        readonly code?: number,
    ) {
        super(message);
        this.name = 'SubscriptionError';
    }
}
