import type { Output } from '../cli/cli-io.js';

/** The status codes of gRPC, each at its number. */
const NAMES = [
    'OK',
    'CANCELLED',
    'UNKNOWN',
    'INVALID_ARGUMENT',
    'DEADLINE_EXCEEDED',
    'NOT_FOUND',
    'ALREADY_EXISTS',
    'PERMISSION_DENIED',
    'RESOURCE_EXHAUSTED',
    'FAILED_PRECONDITION',
    'ABORTED',
    'OUT_OF_RANGE',
    'UNIMPLEMENTED',
    'INTERNAL',
    'UNAVAILABLE',
    'DATA_LOSS',
    'UNAUTHENTICATED',
];

/** The status of a gRPC call as a person reads it, `5 NOT_FOUND`: green when it is OK. */
export function grpcStatusText(status: number, output: Output): string {
    const text = `${String(status)} ${NAMES[status] ?? 'UNKNOWN'}`;

    return output.paint(status === 0 ? 'green' : 'red', text);
}
