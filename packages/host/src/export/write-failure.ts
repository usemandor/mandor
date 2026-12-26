import { failure, type ErrorCode } from '@mandor/ipc';

/** What the system calls a refused write, as what the person can do about it. */
const CODE_OF_ERRNO: Readonly<Partial<Record<string, ErrorCode>>> = {
    EACCES: 'fs-permission',
    EPERM: 'fs-permission',
    EROFS: 'fs-permission',
    ENOSPC: 'fs-full',
    EDQUOT: 'fs-full',
};

/** The message is the name of the fault and nothing else: the one of the system carries paths. */
export function writeFailure(error: unknown): ReturnType<typeof failure> {
    const errno = errnoOf(error);

    return failure(CODE_OF_ERRNO[errno] ?? 'fs-write', errno);
}

function errnoOf(error: unknown): string {
    if (!(error instanceof Error)) {
        return 'unknown fault';
    }

    return 'code' in error ? String(error.code) : error.name;
}
