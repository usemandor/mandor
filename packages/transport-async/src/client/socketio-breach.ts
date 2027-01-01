import { socketFailureReasonOf, type SocketFailureReason } from './socket-failure-reason.js';

/** The endings of a live socket that say why: what the server sent ended it. */
const BREACHES: ReadonlySet<SocketFailureReason> = new Set(['too-large', 'protocol', 'foreign']);

/**
 * The error behind an ending of the protocol, when it says why: a frame past the limit or out of
 * the rules, which it hands over as the detail, or a packet it cannot read. Any other drop stays
 * a quiet close: the line went, and nothing else says why.
 */
export function breachOf(reason: string, detail: unknown): Error | undefined {
    if (reason === 'parse error') {
        return Object.assign(new Error(reason), { code: 'parser error' });
    }

    if (detail instanceof Error && BREACHES.has(socketFailureReasonOf(detail))) {
        return detail;
    }

    return undefined;
}

/** The error `ws` raises for a frame past the limit, so the event that passes it ends the same way. */
export function tooLargeError(size: number, limit: number): Error {
    return Object.assign(
        new Error(`Max payload size exceeded: ${String(size)} > ${String(limit)}`),
        { code: 'WS_ERR_UNSUPPORTED_MESSAGE_LENGTH' },
    );
}
