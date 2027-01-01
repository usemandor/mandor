/** A header of the person that cannot travel as written. */
export class MetadataError extends Error {
    readonly key: string;

    constructor(key: string, reason: string) {
        super(`metadata "${key}" ${reason}`);
        this.name = 'MetadataError';
        this.key = key;
    }
}
