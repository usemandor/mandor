import { ClientSecretPost, None, type ClientAuth } from 'oauth4webapi';

import type { OAuth2ClientCredentials, OAuth2CodePkce } from '@mandor/schema';

import { rememberSessionSecrets, sessionSecrets } from '../../secret/session-secrets.js';
import { AuthTokenError } from '../auth-token-error.js';

/** The client a level speaks for. Without an id no token can be asked for in its name. */
export function oauthClientOf(auth: { clientId: string }): { client_id: string } {
    if (auth.clientId === '') {
        throw new AuthTokenError('auth-token-failed', 'the client id is empty');
    }

    return { client_id: auth.clientId };
}

/** The header spells the pair in base64: with a secret in it, a server that echoes it is hidden. */
function hideAsSent(pair: string, sent: string): void {
    if (sessionSecrets().some((held) => held !== '' && pair.includes(held))) {
        rememberSessionSecrets([sent]);
    }
}

/**
 * The Basic header with the id and the secret as they are, in UTF-8. RFC 6749 §2.3.1 form-encodes
 * the two first, `-` `.` and `_` included, but few servers decode them: the rest answer
 * `invalid_client`, and the clients people compare with send the two untouched.
 */
function basicHeader(clientSecret: string): ClientAuth {
    return (_server, client, _body, headers) => {
        const pair = `${client.client_id}:${clientSecret}`;
        const sent = Buffer.from(pair, 'utf8').toString('base64');

        hideAsSent(pair, sent);
        headers.set('authorization', `Basic ${sent}`);
    };
}

/** An empty secret is left out of the body, which the standard allows: the server answers. */
function bodySecret(clientSecret: string): ClientAuth {
    return clientSecret === '' ? None() : ClientSecretPost(clientSecret);
}

/** Where the secret of a client credentials level travels: the Basic header, or the body. */
const SECRET_CARRIERS: Readonly<
    Record<OAuth2ClientCredentials['clientAuth'], (secret: string) => ClientAuth>
> = {
    basic: basicHeader,
    body: bodySecret,
};

/**
 * How the client proves itself at the token endpoint. A client credentials level says where its
 * secret travels; a code flow with a secret uses the Basic header the standard defaults to, and
 * one without a secret is a public client that proves nothing.
 */
export function clientAuthenticationOf(auth: OAuth2ClientCredentials | OAuth2CodePkce): ClientAuth {
    if (auth.type === 'oauth2-code-pkce') {
        return auth.clientSecret === undefined || auth.clientSecret === ''
            ? None()
            : basicHeader(auth.clientSecret);
    }

    return SECRET_CARRIERS[auth.clientAuth](auth.clientSecret);
}
