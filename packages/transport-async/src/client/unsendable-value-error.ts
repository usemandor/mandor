import type { UnsendablePart } from './unsendable-part.js';

/** A header or a subprotocol with characters that do not fit, refused before anything is sent. */
export class UnsendableValueError extends Error {
    constructor(
        readonly part: UnsendablePart,
        /** The offender, named: what the person has to look for. */
        readonly answer: string,
    ) {
        super(`the ${part} ${answer} cannot be sent: it has characters a handshake does not take`);
        this.name = 'UnsendableValueError';
    }
}
