import { AuthTokenError, UnsupportedProxyError } from '@mandor/runner';
import { RenewalError } from '@mandor/transport-async';

/** The ways a token fails that are not the server of tokens saying no. */
const REASON_OF_TOKEN: Partial<Record<AuthTokenError['code'], RenewalError['reason']>> = {
    'auth-interactive': 'sign-in',
    'request-timeout': 'timeout',
    'request-tls': 'tls',
    'request-unreachable': 'refused',
};

/**
 * Why a handshake could not be resolved again, as the reason an attempt failed for. Only a token
 * keeps its words: any other failure may name a file or a place of this machine.
 */
export function renewalRefusal(error: unknown): RenewalError {
    if (error instanceof AuthTokenError) {
        return new RenewalError(REASON_OF_TOKEN[error.code] ?? 'auth', error.message);
    }

    return new RenewalError(error instanceof UnsupportedProxyError ? 'proxy-url' : 'unknown');
}
