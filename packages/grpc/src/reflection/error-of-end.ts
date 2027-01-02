import type { CallEnd } from '../call/call-report.js';

import { ReflectionError } from './reflection-error.js';

const DEADLINE_EXCEEDED = 4;
const UNIMPLEMENTED = 12;

/** What a reflection call that ended without its answer means. */
export function errorOfEnd(end: CallEnd, deadlineMs: number): ReflectionError {
    if (end.failure !== undefined) {
        return new ReflectionError('unreachable', end.message, end);
    }

    if (end.code === UNIMPLEMENTED && end.source === 'server') {
        return new ReflectionError('unsupported', 'the server does not offer reflection', end);
    }

    return new ReflectionError('failed', wordsOf(end, deadlineMs), end);
}

/** The words of the server stand; what this end made up is said as it bears on the reading. */
function wordsOf({ code, message, source }: CallEnd, deadlineMs: number): string {
    if (code === 0) {
        return 'the server closed without answering';
    }

    if (code === DEADLINE_EXCEEDED && source === 'client') {
        return `the server did not answer the reading within ${String(deadlineMs)} ms`;
    }

    return message;
}

/** The one failure that says to try the older version of the service. */
export function isUnimplemented(error: unknown): boolean {
    return error instanceof ReflectionError && error.end?.code === UNIMPLEMENTED;
}
