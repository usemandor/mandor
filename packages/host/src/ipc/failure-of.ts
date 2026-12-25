import { GitError } from '@mandor/git';
import { failure, type Err, type ErrorCode } from '@mandor/ipc';
import { failureOfRun } from '@mandor/runner';
import {
    NameTakenError,
    PickTooLargeError,
    RootItemError,
    SavedGraphqlSchemaMissingError,
    SavedGraphqlSchemaTooLargeError,
} from '@mandor/store-fs';

import { FolderGoneError } from '../collection/folder-gone-error.js';
import { ConflictOpenError } from '../conflict/conflict-open-error.js';
import { OriginForeignError } from '../origin/origin-foreign-error.js';
import { OriginUnreachableError } from '../origin/origin-unreachable-error.js';

/** An error class the bridge reports with one code, whatever the instance says. */
type CodedBy = {
    error: abstract new (...args: never[]) => Error;
    code: ErrorCode;
};

/** Errors that carry no code of their own: each class always means the same refusal. */
const CODE_OF_CLASS: readonly CodedBy[] = [
    // The address answered with somebody else's work. The interface says so and brings nothing.
    { error: OriginForeignError, code: 'origin-foreign' },
    // The address did not answer, so there is nothing to open. The interface says to check it.
    { error: OriginUnreachableError, code: 'origin-unreachable' },
    // A clash was asked to close with questions left: nothing was written, and the tab says so.
    { error: ConflictOpenError, code: 'conflict-open' },
    // A write reached a folder that is gone: nothing was written.
    { error: FolderGoneError, code: 'not-found' },
    // The name asked for is somebody else's, and nothing was written. The interface says so.
    { error: NameTakenError, code: 'name-taken' },
    // The pick weighs more than an import reads: nothing was kept, and the interface says the limits.
    { error: PickTooLargeError, code: 'import-too-large' },
    // A move the shape of the collection refuses came from the renderer: the request was bad.
    { error: RootItemError, code: 'bad-request' },
    // The schema asked for is not in the workspace any more: nothing was read or written.
    { error: SavedGraphqlSchemaMissingError, code: 'graphql-schema-missing' },
    // The SDL on disk weighs more than main reads: it was refused by its size, never loaded.
    { error: SavedGraphqlSchemaTooLargeError, code: 'graphql-schema-too-large' },
];

/**
 * Turns whatever a handler threw into the refusal that crosses the bridge. The code is what
 * the interface decides on and the message is for the log alone: git prints remotes and the
 * filesystem prints paths of the user, and neither belongs on the screen.
 */
export function failureOf(error: unknown): Err {
    const coded = CODE_OF_CLASS.find((entry) => error instanceof entry.error);

    if (error instanceof GitError) {
        return failure(error.code, error.detail);
    }

    if (coded !== undefined && error instanceof Error) {
        return failure(coded.code, error.message);
    }

    // What a run throws, reading the work or reaching the network, has the codes of the runner.
    return failureOfRun(error);
}
