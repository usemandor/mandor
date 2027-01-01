/** A message handed to a call that takes no more. */
export class CallClosedError extends Error {
    constructor() {
        super('the call takes no more messages');
        this.name = 'CallClosedError';
    }
}
