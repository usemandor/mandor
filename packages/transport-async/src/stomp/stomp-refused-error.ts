/** The server answered with an ERROR frame, which ends the connection. */
export class StompRefusedError extends Error {
    readonly reason = 'rejected';

    constructor(
        /** Its `message` header, or nothing when it wrote none. */
        readonly summary: string,
        /** That header and the body, as one text to be read. */
        readonly answer: string,
    ) {
        super(`the server answered ERROR: ${summary}`);
        this.name = 'StompRefusedError';
    }
}
