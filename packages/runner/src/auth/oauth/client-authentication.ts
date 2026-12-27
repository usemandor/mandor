import { ClientSecretPost, None, type ClientAuth } from 'oauth4webapi';

import type { OAuth2ClientCredentials, OAuth2CodePkce } from '@mandor/schema';

/**
 * The Basic header with the id and the secret as they are, in UTF-8. RFC 6749 §2.3.1 form-encodes
 * the two first, `-` `.` and `_` included, but few servers decode them: the rest answer
 * `invalid_client`, and the clients people compare with send the two untouched.
 */
function basicHeader(clientSecret: string): ClientAuth {
    return (_server, client, _body, headers) => {
        const pair = Buffer.from(`${client.client_id}:${clientSecret}`, 'utf8');

        headers.set('authorization', `Basic ${pair.toString('base64')}`);
    };
}

/** Where the secret of a client credentials level travels: the Basic header, or the body. */
const SECRET_CARRIERS: Readonly<
    Record<OAuth2ClientCredentials['clientAuth'], (secret: string) => ClientAuth>
> = {
    basic: basicHeader,
    body: ClientSecretPost,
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
