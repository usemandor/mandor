/** An answer that opens no event stream: a status, a content type or a coding that is not one. */
export class SseRefusedError extends Error {
    readonly reason = 'rejected';

    constructor(
        detail: string,
        /** The status, the headers and the start of the body, as one text to be read. */
        readonly answer: string,
    ) {
        super(`not an event stream: the server answered ${detail}`);
        this.name = 'SseRefusedError';
    }
}
