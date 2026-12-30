import { type Err, type ErrorCode, failure } from '@mandor/ipc';
import { FileReadError, ModelMissingError, ModelRenameError } from '@mandor/store-fs';

import { writeFailure } from '../export/write-failure.js';
import { failureOf } from '../ipc/failure-of.js';

type Refusal = {
    error: abstract new (...args: never[]) => Error;
    code: ErrorCode;
    /** For the log: the message of the error itself names files. */
    message: string;
};

/** The first class that fits: a model that is missing is also a file that cannot be read. */
const REFUSALS: readonly Refusal[] = [
    { error: ModelMissingError, code: 'not-found', message: 'The model is not there' },
    { error: ModelRenameError, code: 'fs-write', message: 'The model was not renamed' },
    { error: FileReadError, code: 'fs-read', message: 'A file of the models cannot be read' },
];

/** What the system answers, by its errno: something gone, or a write it refused. */
function systemFailure(error: Error): Err {
    const gone = 'code' in error && error.code === 'ENOENT';

    return gone ? failure('not-found', 'ENOENT') : writeFailure(error);
}

/** The refusal a window hears about a model: a code of the contract, and never a path. */
export function modelFailure(error: unknown): Err {
    const refusal = REFUSALS.find((each) => error instanceof each.error);

    if (refusal !== undefined) {
        return failure(refusal.code, refusal.message);
    }

    const system = error instanceof Error && 'syscall' in error;

    return system ? systemFailure(error) : failureOf(error);
}
