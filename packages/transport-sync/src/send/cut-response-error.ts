import type { SyncResponse } from '../response/sync-response.js';

/**
 * A hop whose head arrived and whose body did not arrive whole: what there is of the response, and
 * why. It crosses the redirect and authentication loops, and `sendRequest` turns it into the
 * `SyncSendError` of the send.
 */
export class CutResponseError extends Error {
    constructor(
        readonly why: Error,
        public response: SyncResponse,
    ) {
        super(why.message, { cause: why });
        this.name = 'CutResponseError';
    }
}
