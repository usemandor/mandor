import { afterEach, describe, expect, it } from 'vitest';

import { requestRefresh } from '../../../src/auth/oauth/refresh-grant.js';
import { startTokenServer, type FakeTokenServer } from '../../../src/testing/token-server.js';

let server: FakeTokenServer;

afterEach(async () => {
    await server.close();
});

function auth() {
    return {
        type: 'oauth2-client-credentials' as const,
        tokenUrl: `${server.origin}/token`,
        clientId: 'client',
        clientSecret: 's3cret',
        clientAuth: 'body' as const,
    };
}

describe('requestRefresh', () => {
    it('asks for a refresh_token grant and keeps the refresh token the server did not rotate', async () => {
        server = await startTokenServer(() => ({
            body: { access_token: 'renewed', token_type: 'Bearer', expires_in: 60 },
        }));

        const token = await requestRefresh(auth(), 'the-refresh');

        expect(token).toMatchObject({ accessToken: 'renewed', refreshToken: 'the-refresh' });
        expect(server.requests[0]?.body.get('grant_type')).toBe('refresh_token');
        expect(server.requests[0]?.body.get('refresh_token')).toBe('the-refresh');
    });

    it.each([
        ['an OAuth error', { status: 400, body: { error: 'invalid_grant' } }],
        ['any other 4xx', { status: 401, body: 'who are you' }],
    ])('gives nothing when the server turns the token down with %s', async (_answer, reply) => {
        server = await startTokenServer(() => reply);

        await expect(requestRefresh(auth(), 'revoked')).resolves.toBeNull();
    });

    /** A broken answer says nothing of the permission: the refresh token is kept for later. */
    it('fails, and takes the token for refused by nobody, when a 200 carries no token', async () => {
        server = await startTokenServer(() => ({ body: { token_type: 'Bearer' } }));

        await expect(requestRefresh(auth(), 'the-refresh')).rejects.toMatchObject({
            code: 'auth-token-failed',
        });
    });

    it.each([408, 429, 500, 503])(
        'fails when the server cannot answer now, with a %s',
        async (status) => {
            server = await startTokenServer(() => ({ status, body: { error: 'server_error' } }));

            await expect(requestRefresh(auth(), 'the-refresh')).rejects.toMatchObject({
                code: 'auth-token-failed',
            });
        },
    );
});
