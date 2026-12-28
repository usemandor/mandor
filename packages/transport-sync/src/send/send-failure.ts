import type { HeldSpill } from '../body/held-spill.js';
import type { SyncRequest } from '../request/sync-request.js';
import { CutResponseError } from './cut-response-error.js';
import type { AbortSource } from './error-reason-of.js';
import { namingUnfitHeader } from './naming-unfit-header.js';
import { sendErrorOf } from './send-error-of.js';
import { SyncSendError } from './sync-send-error.js';
import { unsentReasonOf } from './unsent-reason.js';

/** Whether the request of the hop being sent reached its socket: undici hands the controller then. */
export type Wire = { started: boolean };

/**
 * The error a send leaves with. A request that never reached its socket was not sent, and its
 * reason says so: the window must not say the server may have applied what it never received.
 */
function failure(error: unknown, source: () => AbortSource, wire: Wire): SyncSendError {
    const failed = error instanceof SyncSendError ? error : sendErrorOf(error, source());
    const reason = wire.started ? failed.reason : unsentReasonOf(failed.reason);

    return reason === failed.reason
        ? failed
        : new SyncSendError(reason, `request was never sent: ${failed.message}`);
}

/**
 * The error of a send that failed: the reason it names, and what arrived of the response when its
 * head did, its body filed where the send spills.
 */
export async function sendFailure(
    error: unknown,
    held: {
        source: () => AbortSource;
        wire: Wire;
        spill: HeldSpill;
        headers: SyncRequest['headers'];
    },
): Promise<SyncSendError> {
    const cut = error instanceof CutResponseError ? error : undefined;
    const named = failure(cut?.why ?? error, held.source, held.wire);
    const failed = namingUnfitHeader(named, held.headers);

    if (cut !== undefined) {
        // A body that cannot be filed leaves the send with its error alone.
        const filed = await held.spill.file(cut.response).catch(() => undefined);

        if (filed !== undefined) {
            failed.response = filed;
        }
    }

    return failed;
}
