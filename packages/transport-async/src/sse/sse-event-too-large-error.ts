/** An event that passed the size the connection admits: it is never held whole, nor handed over. */
export class SseEventTooLargeError extends Error {
    readonly reason = 'too-large';

    constructor(maximumBytes: number) {
        super(`an event of the stream is larger than ${String(maximumBytes)} bytes`);
        this.name = 'SseEventTooLargeError';
    }
}
