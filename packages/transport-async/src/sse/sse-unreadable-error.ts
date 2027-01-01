/** A stream that does not come in the compression it names: none of it can be read. */
export class SseUnreadableError extends Error {
    readonly reason = 'unreadable';
    readonly answer: string;

    constructor(cause: Error) {
        super(`the compressed stream cannot be read: ${cause.message}`, { cause });
        this.name = 'SseUnreadableError';
        this.answer = this.message;
    }
}
