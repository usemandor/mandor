import { afterEach, describe, expect, it } from 'vitest';

import { requestClientCredentials } from '../../../src/auth/oauth/client-credentials.js';
import { reachFailure } from '../../../src/auth/oauth/reach-failure.js';
import { requestRefresh } from '../../../src/auth/oauth/refresh-grant.js';
import {
    forgetSessionSecrets,
    rememberSessionSecrets,
} from '../../../src/secret/session-secrets.js';
import { startTokenServer } from '../../../src/testing/token-server.js';

const URL_OF_TOKEN = 'https://idp.example.com:8443/token?key=1';

function failed(code: string, message: string): TypeError {
    return new TypeError('fetch failed', { cause: Object.assign(new Error(message), { code }) });
}

afterEach(() => {
    forgetSessionSecrets();
});

describe('a token endpoint that gives no answer', () => {
    it.each([
        ['ECONNREFUSED', 'connect ECONNREFUSED 10.0.0.1:8443', 'request-unreachable'],
        ['ENOTFOUND', 'getaddrinfo ENOTFOUND idp.example.com', 'request-unreachable'],
        ['DEPTH_ZERO_SELF_SIGNED_CERT', 'self-signed certificate', 'request-tls'],
        ['EPROTO', 'write EPROTO: tls/ssl alert handshake failure', 'request-tls'],
        ['UND_ERR_CONNECT_TIMEOUT', 'Connect Timeout Error', 'request-timeout'],
        ['ECONNRESET', 'read ECONNRESET', 'request-closed'],
    ])('is told by its host and reason on %s', (system, words, code) => {
        expect(reachFailure(URL_OF_TOKEN, failed(system, words))).toMatchObject({
            code,
            message: `idp.example.com:8443: ${words}`,
        });
    });

    it('is told as out of time when the deadline runs out', () => {
        const deadline = new DOMException(
            'The operation was aborted due to timeout',
            'TimeoutError',
        );

        expect(reachFailure(URL_OF_TOKEN, deadline)).toMatchObject({
            code: 'request-timeout',
            message: 'idp.example.com:8443: The operation was aborted due to timeout',
        });
    });

    it('is told by its system code when the system gave no words', () => {
        expect(reachFailure(URL_OF_TOKEN, failed('ECONNRESET', ''))).toMatchObject({
            code: 'request-closed',
            message: 'idp.example.com:8443: ECONNRESET',
        });
    });

    it('says every address it tried, when a name has several', () => {
        const attempts = new AggregateError(
            [
                new Error('connect ECONNREFUSED ::1:1'),
                new Error('connect ECONNREFUSED 127.0.0.1:1'),
            ],
            '',
        );
        const error = new TypeError('fetch failed', { cause: attempts });

        expect(reachFailure('http://localhost:1/token', error)?.message).toBe(
            'localhost:1: connect ECONNREFUSED ::1:1, connect ECONNREFUSED 127.0.0.1:1',
        );
    });

    it.each([
        ['a cancel', new DOMException('This operation was aborted', 'AbortError')],
        ['an error that is not of the network', new Error('broken')],
        // A cancel with a reason of its own makes `fetch` reject with the reason itself.
        ['the bare reason of a cancel', 'closed'],
    ])('leaves %s as it came', (_what, error) => {
        expect(reachFailure(URL_OF_TOKEN, error)).toBeUndefined();
    });

    it('hides a secret the host was written with', () => {
        rememberSessionSecrets(['idp-hidden']);

        const error = failed('ENOTFOUND', 'getaddrinfo ENOTFOUND idp-hidden.example');

        expect(reachFailure('https://idp-hidden.example/t', error)?.message).not.toContain(
            'idp-hidden',
        );
    });

    it('is told so by a grant and by a renewal, which keeps the refresh token', async () => {
        const server = await startTokenServer(() => ({ body: {} }));
        const auth = {
            type: 'oauth2-client-credentials' as const,
            tokenUrl: `${server.origin}/token`,
            clientId: 'client',
            clientSecret: 's',
            clientAuth: 'basic' as const,
        };
        const said = {
            code: 'request-unreachable',
            message: `${new URL(server.origin).host}: connect ECONNREFUSED ${new URL(server.origin).host}`,
        };

        await server.close();

        await expect(requestClientCredentials(auth)).rejects.toMatchObject(said);
        await expect(requestRefresh(auth, 'kept')).rejects.toMatchObject(said);
    });
});
