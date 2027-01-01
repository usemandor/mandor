import type { CallEnd } from '../call/call-report.js';

/**
 * Why a contract could not be read from a server. `unsupported`: it answered and has no
 * reflection. `unreachable`: it was never talked to. `end` is how its call finished, when it did.
 */
export class ReflectionError extends Error {
    readonly kind: 'unsupported' | 'unreachable' | 'cancelled' | 'failed';
    readonly end: CallEnd | undefined;

    constructor(kind: ReflectionError['kind'], message: string, end?: CallEnd) {
        super(message);
        this.name = 'ReflectionError';
        this.kind = kind;
        this.end = end;
    }
}
