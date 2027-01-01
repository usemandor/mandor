/** Server-sent events travel one way: nothing can be written to the stream, and none is faked. */
export class SseSendError extends Error {
    constructor() {
        super('nothing can be sent over server-sent events: the stream only comes from the server');
        this.name = 'SseSendError';
    }
}
