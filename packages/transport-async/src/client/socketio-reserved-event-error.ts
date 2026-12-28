/** An emission under a name the protocol keeps for itself, which never leaves. */
export class SocketIoReservedEventError extends Error {
    constructor(readonly answer: string) {
        super(`Socket.IO reserves the event name "${answer}"`);
        this.name = 'SocketIoReservedEventError';
    }
}
