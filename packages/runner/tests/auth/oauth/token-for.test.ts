import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { tokenKey, tokenKeyOfAuth } from '../../../src/auth/oauth/token-key.js';
import { tokenFor, type SignIn } from '../../../src/auth/oauth/token-for.js';
import { memoryTokenStore, type TokenStore } from '../../../src/auth/oauth/token-store.js';
import { forgetSessionSecrets, sessionSecrets } from '../../../src/secret/session-secrets.js';
import { startTokenServer, type FakeTokenServer } from '../../../src/testing/token-server.js';

const WORKSPACE = 'api-de-pagos';

const ROOT = '/origin';

let server: FakeTokenServer;
let store: TokenStore;
let reads = 0;
let issued = 0;

beforeEach(async () => {
    const memory = memoryTokenStore();

    reads = 0;
    issued = 0;
    forgetSessionSecrets();
    store = {
        read: (root, key) => {
            reads += 1;

            return memory.read(root, key);
        },
        write: (root, key, token) => memory.write(root, key, token),
    };
    server = await startTokenServer((request) => {
        issued += 1;

        return {
            body: {
                access_token: `token-${String(issued)}`,
                token_type: 'Bearer',
                expires_in: 3600,
                ...(request.body.get('grant_type') === 'refresh_token'
                    ? { refresh_token: 'rotated' }
                    : {}),
            },
        };
    });
});

afterEach(async () => {
    await server.close();
});

function auth(tokenUrl = `${server.origin}/token`) {
    return {
        type: 'oauth2-client-credentials' as const,
        tokenUrl,
        clientId: 'client',
        clientSecret: 's3cret',
        clientAuth: 'basic' as const,
    };
}

function pkce() {
    return {
        type: 'oauth2-code-pkce' as const,
        authorizationUrl: `${server.origin}/authorize`,
        tokenUrl: `${server.origin}/token`,
        clientId: 'client',
    };
}

function keyOf(environmentId: string | null = 'staging'): string {
    return tokenKey({
        flow: 'oauth2-client-credentials',
        tokenUrl: `${server.origin}/token`,
        clientId: 'client',
        workspaceId: WORKSPACE,
        environmentId,
    });
}

function input(environmentId: string | null = 'staging') {
    return { root: ROOT, workspaceId: WORKSPACE, environmentId, auth: auth(), oauth: { store } };
}

describe('tokenFor', () => {
    it('asks for a token when there is none, and files it in the store', async () => {
        const token = await tokenFor(input());

        expect(token.accessToken).toBe('token-1');
        expect(await store.read(ROOT, keyOf())).toEqual(token);
    });

    /** Each origin files its own token: one that waited on another's would keep an empty store. */
    it('asks once per origin when two ask for the same token at the same moment', async () => {
        const [mine, theirs] = await Promise.all([
            tokenFor(input()),
            tokenFor({ ...input(), root: '/another' }),
        ]);

        expect(server.requests).toHaveLength(2);
        expect(await store.read(ROOT, keyOf())).toEqual(mine);
        expect(await store.read('/another', keyOf())).toEqual(theirs);
    });

    it('serves the store without asking again while the token is valid', async () => {
        await tokenFor(input());

        const again = await tokenFor(input());

        expect(again.accessToken).toBe('token-1');
        expect(server.requests).toHaveLength(1);
    });

    it('does not share a token between environments', async () => {
        await tokenFor(input('staging'));
        await tokenFor(input('prod'));

        expect(server.requests).toHaveLength(2);
    });

    it('renews with the refresh token when the stored one has expired', async () => {
        await store.write(ROOT, keyOf(), {
            accessToken: 'stale',
            refreshToken: 'the-refresh',
            expiresAt: Date.now() - 1000,
        });

        const token = await tokenFor(input());

        expect(token.accessToken).toBe('token-1');
        expect(server.requests[0]?.body.get('grant_type')).toBe('refresh_token');
        expect(server.requests[0]?.body.get('refresh_token')).toBe('the-refresh');
        expect(token.refreshToken).toBe('rotated');
    });

    it('treats a token about to expire as expired: it would die in flight', async () => {
        await store.write(ROOT, keyOf(), { accessToken: 'stale', expiresAt: Date.now() + 10_000 });

        expect((await tokenFor(input())).accessToken).toBe('token-1');
    });

    it('asks for a new grant when it expired and there is no refresh token', async () => {
        await store.write(ROOT, keyOf(), { accessToken: 'stale', expiresAt: Date.now() - 1000 });

        const token = await tokenFor(input());

        expect(token.accessToken).toBe('token-1');
        expect(server.requests[0]?.body.get('grant_type')).toBe('client_credentials');
    });

    it('falls back to a new grant when the refresh token is refused', async () => {
        await server.close();

        let calls = 0;

        server = await startTokenServer((request) => {
            calls += 1;

            return request.body.get('grant_type') === 'refresh_token'
                ? { status: 400, body: { error: 'invalid_grant' } }
                : { body: { access_token: 'granted', token_type: 'Bearer', expires_in: 60 } };
        });
        await store.write(ROOT, keyOf(), {
            accessToken: 'stale',
            refreshToken: 'revoked',
            expiresAt: Date.now() - 1000,
        });

        expect(
            (await tokenFor({ ...input(), auth: auth(`${server.origin}/token`) })).accessToken,
        ).toBe('granted');
        expect(calls).toBe(2);
    });

    /** Stopping is not a refusal: falling back to a new grant would ask after being told not to. */
    it('stops when the refresh is cancelled, without asking for a new grant', async () => {
        await store.write(ROOT, keyOf(), {
            accessToken: 'stale',
            refreshToken: 'the-refresh',
            expiresAt: Date.now() - 1000,
        });

        await expect(tokenFor({ ...input(), signal: AbortSignal.abort() })).rejects.toMatchObject({
            code: 'auth-cancelled',
        });
        expect(server.requests).toHaveLength(0);
    });

    it('refuses a scheme that is not http before any network or store', async () => {
        await expect(
            tokenFor({ ...input(), auth: auth('file:///etc/passwd') }),
        ).rejects.toMatchObject({ code: 'auth-token-failed' });
        expect(reads).toBe(0);
    });

    it('remembers the token as a secret of the session, so no edge writes it out', async () => {
        await tokenFor(input());

        expect(sessionSecrets()).toContain('token-1');
    });
});

describe('tokenFor with the authorization code flow', () => {
    /** A run with nobody at a browser says so, instead of waiting for a sign-in that never comes. */
    it('fails as interactive when there is no one to sign in, and asks the server nothing', async () => {
        await expect(tokenFor({ ...input(), auth: pkce() })).rejects.toMatchObject({
            code: 'auth-interactive',
        });
        expect(server.requests).toHaveLength(0);
    });

    /** A network that is down says nothing of the permission: no browser is opened over it. */
    it('fails when the renewal cannot reach the server, without asking to sign in', async () => {
        const signIn = vi.fn<SignIn>();
        const key = tokenKeyOfAuth(pkce(), WORKSPACE, 'staging');
        const stale = { accessToken: 'stale', refreshToken: 'the-refresh', expiresAt: 0 };
        const request = { ...input(), auth: pkce(), oauth: { store, signIn } };

        await store.write(ROOT, key, stale);
        await server.close();

        await expect(tokenFor(request)).rejects.toMatchObject({ code: 'request-unreachable' });
        expect(signIn).not.toHaveBeenCalled();
        expect(await store.read(ROOT, key)).toEqual(stale);
    });

    it('signs in once, with the resolved level, and serves the store afterwards', async () => {
        const asked: unknown[] = [];
        const signIn: SignIn = (level) => {
            asked.push(level);

            return Promise.resolve({ accessToken: 'signed-in', expiresAt: Date.now() + 60_000 });
        };

        const base = { ...input(), auth: pkce(), oauth: { store, signIn } };

        expect((await tokenFor(base)).accessToken).toBe('signed-in');
        expect((await tokenFor(base)).accessToken).toBe('signed-in');
        expect(asked).toEqual([pkce()]);
    });
});

/** A sign-in that waits for the person: each attempt is answered when the test says so. */
function gatedSignIn() {
    const attempts: { signal: AbortSignal | undefined; grant: (accessToken: string) => void }[] =
        [];
    const signIn: SignIn = (_auth, { signal }) =>
        new Promise((resolve) => {
            attempts.push({
                signal,
                grant: (accessToken) => {
                    resolve({ accessToken, expiresAt: Date.now() + 3_600_000 });
                },
            });
        });

    return { attempts, signIn };
}

describe('tokenFor asked to start over', () => {
    it('leaves the attempt waiting at the browser and never keeps what it grants', async () => {
        const { attempts, signIn } = gatedSignIn();
        const place = { ...input(), auth: pkce(), oauth: { store, signIn } };
        const first = tokenFor(place);

        await vi.waitFor(() => {
            expect(attempts).toHaveLength(1);
        });

        const second = tokenFor({ ...place, restart: true });

        await vi.waitFor(() => {
            expect(attempts).toHaveLength(2);
        });
        expect(attempts[0]?.signal?.aborted).toBe(true);
        attempts[1]?.grant('new');
        attempts[0]?.grant('left');

        expect((await second).accessToken).toBe('new');
        expect((await first).accessToken).toBe('new');

        const key = tokenKeyOfAuth(pkce(), WORKSPACE, 'staging');

        expect((await store.read(ROOT, key))?.accessToken).toBe('new');
    });

    it('asks for a new token although the stored one is valid', async () => {
        await tokenFor(input());

        const again = await tokenFor({ ...input(), restart: true });

        expect(again.accessToken).toBe('token-2');
    });
});
