import { createSecureContext, type SecureContext, type SecureContextOptions } from 'node:tls';

import { ChannelCredentials } from '@grpc/grpc-js';

import { wordsOfThrown } from '../words-of-thrown.js';

import { ClientCertificateError } from './client-certificate-error.js';
import type { GrpcTls } from './grpc-connection.js';
import { opensslWords } from './openssl-words.js';
import { WithoutIpServername } from './without-ip-servername.js';

/**
 * What is said of a key its passphrase does not open, a PEM one or a PKCS#12 one: by OpenSSL, which
 * Node carries, and by BoringSSL, which Electron does.
 */
const LOCKED = /bad decrypt|mac verify failure|incorrect password/;

/**
 * Only the certificate, the key and the bundle of the client can be refused here: Node takes an
 * authority it cannot read and then trusts nothing with it.
 */
function contextOf(options: SecureContextOptions): SecureContext {
    try {
        return createSecureContext(options);
    } catch (error) {
        const said = opensslWords(wordsOfThrown(error));
        const reason = LOCKED.test(said) ? 'tls-passphrase' : 'client-certificate';

        throw new ClientCertificateError(reason, said);
    }
}

/** Throws a `ClientCertificateError` when the certificate or its passphrase cannot be used. */
export function credentialsOf(secure: boolean, tls: GrpcTls = {}): ChannelCredentials {
    if (!secure) {
        return ChannelCredentials.createInsecure();
    }

    const { verify = true, pfx, ...pem } = tls;
    const context = contextOf({
        ...pem,
        ...(pfx === undefined ? {} : { pfx: Buffer.from(pfx) }),
    });

    const credentials = ChannelCredentials.createFromSecureContext(context, {
        rejectUnauthorized: verify,
    });

    return new WithoutIpServername(credentials);
}
