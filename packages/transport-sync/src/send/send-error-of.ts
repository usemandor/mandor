import { errorMessageOf } from './error-message-of.js';
import { type AbortSource, errorReasonOf } from './error-reason-of.js';
import { SyncSendError } from './sync-send-error.js';
import type { SyncSendReason } from './sync-send-reason.js';

/** What the reason means, said before what Node said, for who reads the line in a terminal. */
const SAID_OF_REASON: Partial<Record<SyncSendReason, string>> = {
    'tls-plain': 'the server speaks no TLS on that port',
    'tls-cut': 'the port may speak no TLS',
    'tls-client-required': 'the server asks for a client certificate and got none',
    'tls-versions': 'the lowest TLS version allowed is above the highest',
    'tls-mismatch':
        'the server turned the TLS handshake down, no version or cipher in common or it asks for a client certificate',
    'tls-authority':
        'no trusted authority signed the server certificate, add its authority in Settings or with --cacert',
};

/** The error a send leaves with, out of whatever killed it. */
export function sendErrorOf(error: unknown, source: AbortSource): SyncSendError {
    const reason = errorReasonOf(error, source);
    const words = errorMessageOf(error);
    const said = SAID_OF_REASON[reason];

    return new SyncSendError(reason, said === undefined ? words : `${said}: ${words}`);
}
