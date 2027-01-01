/** A JSON value that does not fit the message, and the path to it. */
export class MessageError extends Error {
    readonly path: string;
    readonly reason: string;

    constructor(path: readonly string[], reason: string) {
        const where = path.join('').replace(/^\./, '');

        super(where === '' ? reason : `${where}: ${reason}`);

        this.name = 'MessageError';
        this.path = where;
        this.reason = reason;
    }
}
