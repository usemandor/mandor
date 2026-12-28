import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { forgetSessionSecrets, tokenFor, tokenKeyOfAuth } from '@mandor/runner';
import { startTokenServer, type FakeTokenServer } from '@mandor/runner/testing/token-server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const opened = vi.hoisted((): string[] => []);

vi.mock('electron', async () => ({
    safeStorage: (await import('../../support/safe-storage-double.js')).safeStorageDouble(),
    shell: { openExternal: (raw: string) => signInAt(raw) },
}));

import { systemOAuthAccess } from '../../../src/auth/oauth/system-oauth-access.js';
import { forgetToken, readToken } from '../../../src/auth/oauth/token-cache.js';

const WORKSPACE = 'api-de-pagos';

let root: string;
let server: FakeTokenServer;
let issued = 0;

beforeEach(async () => {
    issued = 0;
    opened.length = 0;
    forgetSessionSecrets();
    root = await mkdtemp(join(tmpdir(), 'mandor-oauth-access-'));
    server = await startTokenServer(() => {
        issued += 1;

        return {
            body: {
                access_token: `token-${String(issued)}`,
                token_type: 'Bearer',
                expires_in: 3600,
            },
        };
    });
});

afterEach(async () => {
    await forgetToken(root, keyOf());
    await server.close();
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

/** The person at the browser: approves at once, and the provider sends the code back. */
async function signInAt(raw: string): Promise<void> {
    const url = new URL(raw);
    const back = new URL(url.searchParams.get('redirect_uri') ?? '');

    opened.push(raw);
    back.searchParams.set('code', 'the-code');
    back.searchParams.set('state', url.searchParams.get('state') ?? '');

    await fetch(back);
}

function pkce() {
    return {
        type: 'oauth2-code-pkce' as const,
        authorizationUrl: `${server.origin}/authorize`,
        tokenUrl: `${server.origin}/token`,
        clientId: 'client',
    };
}

function keyOf(): string {
    return tokenKeyOfAuth(pkce(), WORKSPACE, 'staging');
}

function send() {
    return tokenFor({
        root,
        workspaceId: WORKSPACE,
        environmentId: 'staging',
        auth: pkce(),
        oauth: systemOAuthAccess,
    });
}

describe('the OAuth access of the apps', () => {
    it('signs in at the browser of the system once and serves the kept token afterwards', async () => {
        const first = await send();
        const again = await send();

        expect(first.accessToken).toBe('token-1');
        expect(again.accessToken).toBe('token-1');
        expect(opened).toHaveLength(1);
        expect(server.requests).toHaveLength(1);
    });

    it('keeps the token ciphered beside the origin, where the next run finds it', async () => {
        await send();

        expect(await readToken(root, keyOf())).toMatchObject({
            token: { accessToken: 'token-1' },
            storage: 'disk',
        });
    });

    it('makes two sends at the same time wait for one browser, not open two', async () => {
        const [one, two] = await Promise.all([send(), send()]);

        expect(opened).toHaveLength(1);
        expect(one.accessToken).toBe(two.accessToken);
    });
});
