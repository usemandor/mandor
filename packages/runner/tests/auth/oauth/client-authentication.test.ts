import { describe, expect, it } from 'vitest';

import { clientAuthenticationOf } from '../../../src/auth/oauth/client-authentication.js';

const SERVER = { issuer: 'https://idp.example', token_endpoint: 'https://idp.example/token' };
const CLIENT = { client_id: 'client' };

async function apply(auth: Parameters<typeof clientAuthenticationOf>[0], client = CLIENT) {
    const body = new URLSearchParams();
    const headers = new Headers();

    await clientAuthenticationOf(auth)(SERVER, client, body, headers);

    return { body, headers };
}

const CODE = {
    type: 'oauth2-code-pkce' as const,
    authorizationUrl: 'a',
    tokenUrl: 't',
    clientId: 'client',
};

describe('clientAuthenticationOf', () => {
    it('puts the secret of a client credentials level in the Basic header when it says basic', async () => {
        const { body, headers } = await apply({
            type: 'oauth2-client-credentials',
            tokenUrl: 't',
            clientId: 'client',
            clientSecret: 's3cret',
            clientAuth: 'basic',
        });

        expect(headers.get('authorization')).toBe(`Basic ${btoa('client:s3cret')}`);
        expect(body.has('client_secret')).toBe(false);
    });

    it('puts it in the body when the level says body', async () => {
        const { body, headers } = await apply({
            type: 'oauth2-client-credentials',
            tokenUrl: 't',
            clientId: 'client',
            clientSecret: 's3cret',
            clientAuth: 'body',
        });

        expect(body.get('client_secret')).toBe('s3cret');
        expect(headers.has('authorization')).toBe(false);
    });

    it('proves nothing for a code flow without a secret: a public client', async () => {
        for (const clientSecret of [undefined, '']) {
            const { body, headers } = await apply({ ...CODE, clientSecret });

            expect(body.get('client_id')).toBe('client');
            expect(body.has('client_secret')).toBe(false);
            expect(headers.has('authorization')).toBe(false);
        }
    });

    it('uses the Basic header for a code flow that has a secret', async () => {
        const { headers } = await apply({ ...CODE, clientSecret: 's3cret' });

        expect(headers.get('authorization')).toBe(`Basic ${btoa('client:s3cret')}`);
    });

    /** Postman, Insomnia, Bruno and curl send the two as they are; a server rarely decodes them. */
    it('sends the id and the secret of the Basic header as they are, in UTF-8', async () => {
        const client = { client_id: 'mi-app-7f3a' };
        const { headers } = await apply({ ...CODE, clientSecret: 'aB_c-9.x~Z ñ+:%' }, client);
        const pair = Buffer.from('mi-app-7f3a:aB_c-9.x~Z ñ+:%').toString('base64');

        expect(headers.get('authorization')).toBe(`Basic ${pair}`);
    });
});
