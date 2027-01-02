/**
 * An operation that asked for its answer did not get one. `rejected` carries what the server
 * said was wrong with it, as the server said it; the others carry nothing.
 */
export class OperationError extends Error {
    constructor(
        /** Why it did not come back: the reasons a caller tells apart. */
        readonly reason:
            | 'connection-not-graphql'
            | 'connection-not-grpc'
            /** The call a message or a stop was for is over. */
            | 'call-ended'
            | 'connection-lost'
            | 'rejected'
            | 'stopped'
            | 'timeout',
        readonly payload?: unknown,
    ) {
        super(`operation failed: ${reason}`);
        this.name = 'OperationError';
    }
}
