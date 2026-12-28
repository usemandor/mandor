import type { BinaryEncoding } from '@mandor/schema';

/** A binary payload that is not what its encoding says: there are no bytes to send. */
export class PayloadUnreadableError extends Error {
    constructor(readonly encoding: BinaryEncoding) {
        super(`the payload cannot be read as ${encoding}`);
        this.name = 'PayloadUnreadableError';
    }
}
