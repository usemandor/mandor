import type { ErrorCode } from '@mandor/ipc';

import type { GrpcContractFacts } from './grpc-contract-store.js';

/** A `.proto` that does not compile, and a server that kept its services from being read. */
const TOLD: ReadonlySet<ErrorCode> = new Set<ErrorCode>(['grpc-contract', 'grpc-reflection']);

/**
 * What of a failure of gRPC the person reads besides the words of its code. Which file and line
 * of a `.proto` does not compile is theirs to fix, and why a server refused is the server's to
 * say; any other message stays in the log.
 */
export function grpcErrorDetail(code: ErrorCode, message: string): string | undefined {
    return TOLD.has(code) ? message : undefined;
}

/** Why the contract could not be read, and where in its files when it is them. */
export function grpcFailureLines(
    { detail, error }: GrpcContractFacts,
    words: (code: ErrorCode) => string,
): string[] {
    if (error === null) {
        return [];
    }

    const told = grpcErrorDetail(error, detail);

    return told === undefined ? [words(error)] : [words(error), told];
}
