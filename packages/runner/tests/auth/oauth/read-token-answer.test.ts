import { afterEach, describe, expect, it, vi } from 'vitest';

import { requestClientCredentials } from '../../../src/auth/oauth/client-credentials.js';
import { requestRefresh } from '../../../src/auth/oauth/refresh-grant.js';
import {
    forgetSessionSecrets,
    rememberSessionSecrets,
} from '../../../src/secret/session-secrets.js';

const AUTH = {
    type: 'oauth2-client-credentials' as const,
    tokenUrl: 'https://idp.example.com/token',
    clientId: 'client',
    clientSecret: 'the-client-secret',
    clientAuth: 'basic' as const,
};

const TOKEN = '{"access_token":"tok","token_type":"Bearer","expires_in":60}';

function answering(status: number, body: string, type = 'application/json') {
    return () => Promise.resolve(new Response(body, { status, headers: { 'content-type': type } }));
}

function granted(status: number, body: string, type?: string) {
    return requestClientCredentials(AUTH, undefined, answering(status, body, type));
}

afterEach(() => {
    forgetSessionSecrets();
});

describe('a token that comes another way', () => {
    it.each([201, 202])('is kept when it arrives with a %i', async (status) => {
        await expect(granted(status, TOKEN)).resolves.toMatchObject({ accessToken: 'tok' });
    });

    it('is kept when it arrives as a form, as GitHub writes it', async () => {
        const form = 'access_token=tok&token_type=bearer&scope=';

        await expect(
            granted(200, form, 'application/x-www-form-urlencoded; charset=utf-8'),
        ).resolves.toMatchObject({ accessToken: 'tok' });
    });
});

describe('a token the server refuses', () => {
    const REASON = '{"error":"invalid_client","error_description":"Unknown client"}';
    const FORM = 'error=bad_verification_code&error_description=The+code+is+old';

    it.each([
        ['a 400', 400, REASON, 'HTTP 400: invalid_client, Unknown client'],
        ['a 200 that says error', 200, REASON, 'HTTP 200: invalid_client, Unknown client'],
        ['a 201 that says error', 201, REASON, 'HTTP 201: invalid_client, Unknown client'],
        ['a 500 with a message', 500, '{"message":"broken"}', 'HTTP 500: broken'],
        ['a nested message', 400, '{"error":{"message":"bad key"}}', 'HTTP 400: bad key'],
        ['plain text', 401, 'who are you', 'HTTP 401: who are you'],
        ['a 502 that says nothing', 502, '', 'HTTP 502'],
        ['a page', 400, '<h1>bad</h1>', 'HTTP 400'],
    ])('says why on %s', async (_what, status, body, said) => {
        await expect(granted(status, body)).rejects.toMatchObject({
            code: 'auth-token-failed',
            message: said,
        });
    });

    it('says why when the refusal is a form', async () => {
        await expect(granted(200, FORM, 'application/x-www-form-urlencoded')).rejects.toMatchObject(
            {
                message: 'HTTP 200: bad_verification_code, The code is old',
            },
        );
    });

    it('says why when the 401 also names a challenge', async () => {
        const challenged = () =>
            Promise.resolve(
                new Response(REASON, {
                    status: 401,
                    headers: { 'www-authenticate': 'Basic realm="x"' },
                }),
            );

        await expect(requestClientCredentials(AUTH, undefined, challenged)).rejects.toMatchObject({
            message: 'HTTP 401: invalid_client, Unknown client',
        });
    });

    it('hides the secrets the server writes back, and cuts a long reason', async () => {
        rememberSessionSecrets(['the-client-secret']);

        const long = JSON.stringify({
            error: 'invalid_client',
            error_description: `the-client-secret ${'x'.repeat(5_000)}`,
        });
        const refused = await granted(400, long).then(
            () => 'granted',
            (error: unknown) => String(error),
        );

        expect(refused).not.toContain('the-client-secret');
        expect(refused.length).toBeLessThanOrEqual('AuthTokenError: '.length + 300);
        expect(refused).toContain('invalid_client');
    });

    it.each([307, 308])('says where a %i redirects, and does not follow it', async (status) => {
        const moved = vi.fn(() =>
            Promise.resolve(
                new Response(null, { status, headers: { location: 'https://new.example/t?a=1' } }),
            ),
        );

        await expect(requestClientCredentials(AUTH, undefined, moved)).rejects.toMatchObject({
            message: `HTTP ${String(status)}: the endpoint redirects to https://new.example/t, which is not followed`,
        });
        expect(moved).toHaveBeenCalledTimes(1);
    });

    it('still takes a refused refresh token for a permission that is gone', async () => {
        const refusal = answering(400, '{"error":"invalid_grant"}');

        await expect(requestRefresh(AUTH, 'old', undefined, refusal)).resolves.toBeNull();
    });
});
