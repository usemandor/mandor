import { afterEach, describe, expect, it } from 'vitest';

import { requestClientCredentials } from '../../../src/auth/oauth/client-credentials.js';
import { requestRefresh } from '../../../src/auth/oauth/refresh-grant.js';
import { startTokenServer, type FakeTokenServer } from '../../../src/testing/token-server.js';

let server: FakeTokenServer;

afterEach(async () => {
    await server.close();
});

async function auth(answer: Record<string, unknown>) {
    server = await startTokenServer(() => ({ body: answer }));

    return {
        type: 'oauth2-client-credentials' as const,
        tokenUrl: `${server.origin}/token`,
        clientId: 'client',
        clientSecret: 's3cret',
        clientAuth: 'basic' as const,
    };
}

/** Seconds from now until the token dies, rounded to the minute. */
function lifetimeOf(expiresAt: number): number {
    return Math.round((expiresAt - Date.now()) / 60_000) * 60;
}

/** Answers Postman and Insomnia take and the strict reading of the standard refuses. */
describe('the token a provider answers its own way', () => {
    it.each([
        ['without a token type', {}],
        ['with a token type of its own', { token_type: 'bot' }],
        ['with a null refresh token', { token_type: 'Bearer', refresh_token: null }],
        ['with a scope that is a list', { token_type: 'Bearer', scope: ['read'] }],
    ])('is taken %s', async (_name, extra) => {
        const level = await auth({ access_token: 'granted', expires_in: 3600, ...extra });
        const token = await requestClientCredentials(level);

        expect(token.accessToken).toBe('granted');
        expect(token.refreshToken).toBeUndefined();
        expect(lifetimeOf(token.expiresAt)).toBe(3600);
    });

    it('reads a lifetime written as text', async () => {
        const token = await requestClientCredentials(
            await auth({ access_token: 'granted', expires_in: '7200' }),
        );

        expect(lifetimeOf(token.expiresAt)).toBe(7200);
    });

    /** A date past what a calendar holds cannot be written down: the status would fail. */
    it.each([
        ['endless', 1e15],
        ['endless written as text', '1e300'],
        ['negative', -5],
        ['no number', 'soon'],
    ])('keeps a date that can be written when the lifetime is %s', async (_name, lifetime) => {
        const token = await requestClientCredentials(
            await auth({ access_token: 'granted', expires_in: lifetime }),
        );

        expect(() => new Date(token.expiresAt).toISOString()).not.toThrow();
    });

    it('keeps the refresh token it had when the renewal answers a null one', async () => {
        const level = await auth({ access_token: 'renewed', refresh_token: null });
        const token = await requestRefresh(level, 'the-refresh', undefined);

        expect(token?.refreshToken).toBe('the-refresh');
    });

    it('still refuses an answer without a token', async () => {
        await expect(requestClientCredentials(await auth({ ok: true }))).rejects.toMatchObject({
            code: 'auth-token-failed',
        });
    });
});
