/**
 * A send, an operation or a subscription named a connection the manager does not hold. Opening never raises
 * it: an id already held is replaced, not refused.
 */
export class ConnectionManagerError extends Error {
    constructor(
        readonly operation:
            'send' | 'start an operation' | 'stop an operation' | 'subscribe' | 'unsubscribe',
        readonly connectionId: string,
    ) {
        super(`cannot ${operation} on connection: ${connectionId}`);
        this.name = 'ConnectionManagerError';
    }
}
