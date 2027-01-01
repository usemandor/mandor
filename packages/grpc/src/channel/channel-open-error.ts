import type { CallEnd } from '../call/call-report.js';

/**
 * A channel that never opened. `end` says why as it would of a call that found no way to its
 * server: same `failure`, same words.
 */
export class ChannelOpenError extends Error {
    readonly end: CallEnd;

    constructor(end: CallEnd) {
        super(end.message);
        this.name = 'ChannelOpenError';
        this.end = end;
    }
}
