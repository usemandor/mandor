import { AuthTokenError, NetworkFileError, UnsupportedProxyError } from '@mandor/runner';
import { describe, expect, it } from 'vitest';

import { renewalRefusal } from '../../../../src/main/ws/renewal-refusal.js';

describe('why a handshake could not be resolved again', () => {
    it.each([
        ['auth-interactive', 'sign-in'],
        ['auth-token-failed', 'auth'],
        ['request-timeout', 'timeout'],
        ['request-tls', 'tls'],
        ['request-unreachable', 'refused'],
    ] as const)('tells a token that failed with %s as %s, with its words', (code, reason) => {
        expect(renewalRefusal(new AuthTokenError(code, 'said'))).toMatchObject({
            reason,
            answer: 'said',
        });
    });

    it('tells a proxy it cannot go through', () => {
        expect(renewalRefusal(new UnsupportedProxyError('QUIC')).reason).toBe('proxy-url');
    });

    /** Its message carries the path of the certificate. */
    it('keeps the words of any other failure to itself', () => {
        const refusal = renewalRefusal(new NetworkFileError('/home/someone/ca.pem', 'gone'));

        expect(refusal).toMatchObject({ reason: 'unknown', answer: undefined });
    });
});
