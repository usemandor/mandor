import type { CallEnd } from '../call/call-report.js';

import { ReflectionError } from './reflection-error.js';

const UNIMPLEMENTED = 12;

/** What a reflection call that ended without its answer means. */
export function errorOfEnd(end: CallEnd): ReflectionError {
    if (end.failure !== undefined) {
        return new ReflectionError('unreachable', end.message, end);
    }

    if (end.code === UNIMPLEMENTED && end.source === 'server') {
        return new ReflectionError('unsupported', 'the server does not offer reflection', end);
    }

    const message = end.code === 0 ? 'the server closed without answering' : end.message;

    return new ReflectionError('failed', message, end);
}

/** The one failure that says to try the older version of the service. */
export function isUnimplemented(error: unknown): boolean {
    return error instanceof ReflectionError && error.end?.code === UNIMPLEMENTED;
}
