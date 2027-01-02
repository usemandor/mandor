import { jsonAtAnyDepth } from './json-at-any-depth.js';

/**
 * A namespace a v2 server turned the socket down from. Its client hands over the bare value the
 * server sent; here it reads as the refusal of a v4 one does.
 */
export class SocketIoRefusedError extends Error {
    readonly data: undefined = undefined;

    constructor(said: unknown) {
        super(typeof said === 'string' ? said : jsonAtAnyDepth(said));
        this.name = 'SocketIoRefusedError';
    }
}
