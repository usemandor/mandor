import { createSecureContext } from 'node:tls';

import { ChannelCredentials } from '@grpc/grpc-js';

import type { GrpcTls } from './grpc-connection.js';
import { WithoutIpServername } from './without-ip-servername.js';

/** Throws when the certificates or their passphrase cannot be read. */
export function credentialsOf(secure: boolean, tls: GrpcTls = {}): ChannelCredentials {
    if (!secure) {
        return ChannelCredentials.createInsecure();
    }

    const { verify = true, pfx, ...pem } = tls;
    const context = createSecureContext({
        ...pem,
        ...(pfx === undefined ? {} : { pfx: Buffer.from(pfx) }),
    });

    const credentials = ChannelCredentials.createFromSecureContext(context, {
        rejectUnauthorized: verify,
    });

    return new WithoutIpServername(credentials);
}
