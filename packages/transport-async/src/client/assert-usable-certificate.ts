import { createSecureContext } from 'node:tls';

import { ClientCertError } from './client-cert-error.js';
import { tlsOptionsOf, type ClientTls } from './client-network.js';

/**
 * What is said of a key its passphrase does not open, a PEM one or a PKCS#12 bundle: by OpenSSL,
 * which Node carries, and by BoringSSL, which Electron does.
 */
const LOCKED = /bad.decrypt|mac verify failure|incorrect.password/iu;

/** The schemes that shake hands: on any other the certificate is never read. */
const SECURED = new Set(['wss:', 'https:', 'mqtts:', 'stomps:']);

/**
 * Refuses the certificate no handshake can start with, before anything is dialed: node reads it
 * only at the upgrade, and what it throws there says nothing of which setting is at fault.
 */
export function assertUsableCertificate(url: string | URL, tls: ClientTls | undefined): void {
    if (!SECURED.has(new URL(url).protocol)) {
        return;
    }

    try {
        createSecureContext(tlsOptionsOf(tls));
    } catch (error) {
        // Node raises an `Error` for every certificate or key it cannot read.
        const detail = (error as Error).message;

        throw new ClientCertError(
            LOCKED.test(detail) ? 'tls-passphrase' : 'tls-client-cert',
            detail,
        );
    }
}
