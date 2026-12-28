import type { SyncTransport } from '@mandor/runner';
import {
    cutResponseOf,
    headersOnWire,
    sendReasonOf,
    sendRequest,
    withCookieHeader,
} from '@mandor/transport-sync';

/** Request picks its transport here: runner, which sends, is handed it. */
export const SYNC_TRANSPORT: SyncTransport = {
    sendRequest,
    withCookieHeader,
    headersOnWire,
    sendReasonOf,
    cutResponseOf,
};
