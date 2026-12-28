import type { SyncSendReason } from './sync-send-reason.js';

/**
 * What a reason becomes when the request never reached its socket: the clock that ran out was
 * the one of a connection that never came, and a connection cut before the request went out is a
 * server that was not reached. Nothing was sent, so nothing can have been applied.
 */
const UNSENT: Partial<Record<SyncSendReason, SyncSendReason>> = {
    'timeout-total': 'timeout-connect',
    closed: 'unreachable',
    'proxy-cut': 'proxy-failed',
};

/** The reason a send that never wrote its request fails with; the rest say the same either way. */
export function unsentReasonOf(reason: SyncSendReason): SyncSendReason {
    return UNSENT[reason] ?? reason;
}
