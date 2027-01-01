/** What was read or asked to be written breaks the protocol, or passes the size limit. */
export class StompProtocolError extends Error {
    constructor(
        readonly reason: 'protocol' | 'too-large' | 'foreign' | 'unanswered',
        detail: string,
    ) {
        super(`STOMP: ${detail}`);
        this.name = 'StompProtocolError';
    }
}
