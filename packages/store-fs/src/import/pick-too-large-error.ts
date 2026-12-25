import { sizeNameOf } from '@mandor/schema';

/**
 * What the user picked weighs more than an import reads: a file past its own limit, or the pick
 * past the limit of all of it together; `limit` is the one it went past, in bytes. Nothing of it
 * was kept. The path is the one the import names the file by, never where it lives on the disk.
 */
export class PickTooLargeError extends Error {
    constructor(
        readonly path: string,
        readonly limit: number,
    ) {
        super(`${path} is past the ${sizeNameOf(limit)} an import reads`);
        this.name = 'PickTooLargeError';
    }
}
