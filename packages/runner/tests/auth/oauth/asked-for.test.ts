import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { askedFor } from '../../../src/auth/oauth/asked-for.js';
import { requestClientCredentials } from '../../../src/auth/oauth/client-credentials.js';
import { tokenKeyOfAuth } from '../../../src/auth/oauth/token-key.js';
import { startTokenServer, type FakeTokenServer } from '../../../src/testing/token-server.js';

let server: FakeTokenServer;

beforeEach(async () => {
    server = await startTokenServer(() => ({
        body: { access_token: 'fresh', token_type: 'Bearer', expires_in: 60 },
    }));
});

afterEach(async () => {
    await server.close();
});

function auth() {
    return {
        type: 'oauth2-client-credentials' as const,
        tokenUrl: `${server.origin}/token`,
        clientId: 'client',
        clientSecret: 's3cret',
        clientAuth: 'basic' as const,
    };
}

describe('a scope or an audience with nothing written in it', () => {
    it.each(['', '   ', ' \n'])('asks for nothing: %j', (blank) => {
        expect(askedFor(blank)).toBeUndefined();
    });

    it('is left as written once it holds something', () => {
        expect(askedFor(' read  write ')).toBe(' read  write ');
    });

    it('is not sent to the token endpoint', async () => {
        await requestClientCredentials({ ...auth(), scope: '', audience: '  ' });

        expect(server.requests[0]?.body.has('scope')).toBe(false);
        expect(server.requests[0]?.body.has('audience')).toBe(false);
    });

    it('files the token under the same key as none at all', () => {
        expect(tokenKeyOfAuth({ ...auth(), scope: ' ', audience: '' }, 'w', null)).toBe(
            tokenKeyOfAuth(auth(), 'w', null),
        );
    });
});
