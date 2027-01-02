/** A request the server answered by sending it somewhere else, which is not followed. */
export class RedirectedError extends Error {
    readonly reason = 'redirected';

    constructor(
        status: number,
        /** The status, the headers and the start of the body, as one text to be read. */
        readonly answer: string,
    ) {
        super(`the server redirected the request: ${String(status)}`);
        this.name = 'RedirectedError';
    }
}
