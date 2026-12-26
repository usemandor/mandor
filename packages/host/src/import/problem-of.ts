import { FormatInputError, ImportOtherAppError, type AppliedResource } from '@mandor/interop-core';
import type { ImportProblem } from '@mandor/ipc';
import { FormatVersionError } from '@mandor/schema';
import { PickTooLargeError, WorkspaceGoneError } from '@mandor/store-fs';

/** What a code of the system says of a file. */
type FileProblems = ReadonlyMap<string, 'locked' | 'missing' | 'no-room'>;

/** What the system answers when it will not let a file be written, by its code. */
const WRITING: FileProblems = new Map([
    ['EBUSY', 'locked'],
    ['EPERM', 'locked'],
    ['EACCES', 'locked'],
    ['ENOSPC', 'no-room'],
]);

/** While a document is read, what is not there is the file that was picked. */
const READING: FileProblems = new Map([...WRITING, ['ENOENT', 'missing']]);

/** A token that names a place: a full path, one from here, or one that ends in a file. */
const PLACE =
    /(?<![^\s'"`(])(?:\.{0,2}[\\/]|[A-Za-z]:\\)[^\s'"`]*|[^\s'"`]+[\\/][^\s'"`\\/]+\.[A-Za-z0-9]+/gu;

/** What is being read when it fails: the format that was reading. */
export type ProblemContext = { format?: string | undefined };

function codeOf(error: unknown): string | undefined {
    return error instanceof Error && 'code' in error && typeof error.code === 'string'
        ? error.code
        : undefined;
}

/** The last name of each place a message points at: the window shows no path. */
function withoutPlaces(message: string): string {
    return message.replace(PLACE, (place) => place.split(/[\\/]/u).findLast(Boolean) ?? '');
}

/** The refusals that have a class of their own, each with what it says of itself. */
const REFUSALS: readonly ((error: unknown, at: ProblemContext) => ImportProblem | undefined)[] = [
    (error, { format = '' }) =>
        error instanceof FormatInputError
            ? { code: 'refused', format, detail: withoutPlaces(error.problems[0] ?? '') }
            : undefined,
    (error, { format = '' }) =>
        error instanceof FormatVersionError ? { code: 'newer', format } : undefined,
    (error) =>
        error instanceof ImportOtherAppError ? { code: 'other-app', app: error.found } : undefined,
    (error) =>
        error instanceof PickTooLargeError ? { code: 'too-big', limit: error.limit } : undefined,
    (error) => (error instanceof WorkspaceGoneError ? { code: 'workspace-gone' } : undefined),
];

/**
 * Why a document could not be read, from what was thrown. A message of the system carries the path
 * it failed on, so nothing of it is copied: what has no row in a table is named by its code.
 */
export function problemOf(error: unknown, at: ProblemContext = {}): ImportProblem {
    return problemBy(READING, error, at);
}

/**
 * Why a document that was read did not land. The file it came from has nothing to do with it any
 * more: what is not there is something of the origin, which its owner took away meanwhile.
 */
export function problemOfLanding(error: unknown): ImportProblem {
    return problemBy(WRITING, error, {});
}

function problemBy(codes: FileProblems, error: unknown, at: ProblemContext): ImportProblem {
    const refusal = REFUSALS.map((of) => of(error, at)).find((found) => found !== undefined);

    if (refusal !== undefined) {
        return refusal;
    }

    const code = codeOf(error);
    const known = codes.get(code ?? '');

    if (known !== undefined) {
        return { code: known };
    }

    return { code: 'failed', detail: code ?? (error instanceof Error ? error.name : 'Error') };
}

/** Why the write of an entry did not land: by its code, or else by the name of what was thrown. */
export function problemOfRefused({ code, reason = '' }: AppliedResource): ImportProblem {
    const known = WRITING.get(code ?? '');

    return known === undefined
        ? { code: 'failed', detail: code ?? reason.split(':', 1).join('') }
        : { code: known };
}

/**
 * What the log keeps of a fault nobody expected: where it was thrown, and never its message,
 * which may quote the document.
 */
export function faultOf(
    error: unknown,
    { code }: ImportProblem = problemOf(error),
): string | undefined {
    if (code !== 'failed' || !(error instanceof Error)) {
        return undefined;
    }

    const frames = (error.stack ?? '').split('\n').filter((line) => /^\s+at /u.test(line));

    return [error.name, ...frames].join('\n');
}
