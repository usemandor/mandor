import { createSecureContext, type SecureContextOptions } from 'node:tls';

import { SyncSendError } from '../send/sync-send-error.js';
import type { RequestTlsOptions } from './tls-options-of.js';

/**
 * What is said of a key its passphrase does not open, a PEM one or a PKCS#12 bundle: by OpenSSL,
 * which Node carries, and by BoringSSL, which Electron does.
 */
const LOCKED = /bad.decrypt|mac verify failure|incorrect.password/iu;

/** What node refuses these settings with, when it does: it reads them without dialing anything. */
function refusalOf(options: SecureContextOptions): string | undefined {
    try {
        createSecureContext(options);
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }

    return undefined;
}

/**
 * Refuses the TLS settings no handshake can start with, before anything is dialed. Node only reads
 * them at the upgrade, inside a socket event, and through a proxy inside the agent: asked here, the
 * answer is the same on every route, names the setting at fault and leaves no socket open.
 */
export function assertUsableTls({ ciphers, ...certified }: RequestTlsOptions): void {
    const list = refusalOf(ciphers === undefined ? {} : { ciphers });

    if (list !== undefined) {
        throw new SyncSendError('tls-ciphers', `the TLS cipher list cannot be used: ${list}`);
    }

    const pair = refusalOf(certified);

    if (pair === undefined) {
        return;
    }

    if (LOCKED.test(pair)) {
        throw new SyncSendError(
            'tls-passphrase',
            `the passphrase of the client certificate is missing or wrong: ${pair}`,
        );
    }

    throw new SyncSendError('tls-client-cert', `the client certificate cannot be used: ${pair}`);
}
