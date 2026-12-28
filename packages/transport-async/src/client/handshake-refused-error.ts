/** A handshake the server answered with plain HTTP, with what it answered. */
export class HandshakeRefusedError extends Error {
    constructor(
        status: number,
        /** The status, the headers and the start of the body, as one text to be read. */
        readonly answer: string,
    ) {
        // The words `ws` uses, which the reason of a failure is read from.
        super(`Unexpected server response: ${String(status)}`);
        this.name = 'HandshakeRefusedError';
    }
}
