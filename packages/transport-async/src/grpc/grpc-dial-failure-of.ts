import { ChannelOpenError, ClientCertificateError } from '@mandor/grpc';

import { ClientCertError } from '../client/client-cert-error.js';
import { GrpcOpenError } from './grpc-open-error.js';

const CERTIFICATE_REASONS: Record<ClientCertificateError['reason'], ClientCertError['reason']> = {
    'client-certificate': 'tls-client-cert',
    'tls-passphrase': 'tls-passphrase',
};

/** What the engine rejects an opening with, as the reasons of this package tell it. */
export function grpcDialFailureOf(error: unknown): Error {
    if (error instanceof ChannelOpenError) {
        return new GrpcOpenError(error.end.failure, error.end.message);
    }

    if (error instanceof ClientCertificateError) {
        return new ClientCertError(CERTIFICATE_REASONS[error.reason], error.message);
    }

    // The engine only raises errors; anything else is said as it reads.
    return error instanceof Error ? error : new Error(String(error));
}
