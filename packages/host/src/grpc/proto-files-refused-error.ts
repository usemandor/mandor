import type { ErrorCode } from '@mandor/ipc';

/** What was chosen cannot be kept as a definition, and the code the window says why by. */
export class ProtoFilesRefusedError extends Error {
    constructor(
        readonly code: ErrorCode,
        message: string,
    ) {
        super(message);

        this.name = 'ProtoFilesRefusedError';
    }
}
