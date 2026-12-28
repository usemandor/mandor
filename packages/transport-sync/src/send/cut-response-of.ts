import type { SyncResponse } from '../response/sync-response.js';
import { SyncSendError } from './sync-send-error.js';

/**
 * What arrived of the response of a send that failed, or `undefined` when its head never did. Who
 * is handed the transport asks this instead of checking the class, which it never imports.
 */
export function cutResponseOf(error: unknown): SyncResponse | undefined {
    return error instanceof SyncSendError ? error.response : undefined;
}
