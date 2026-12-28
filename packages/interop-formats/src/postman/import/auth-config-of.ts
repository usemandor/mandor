import {
    type AuthDraft,
    type AuthResult,
    type AuthSubject,
    checkedAuth,
    degradation,
    type Degradation,
    type InteropSecurityScheme,
    loopbackPortOf,
    optionalField,
} from '@mandor/interop-core';

import { textOf } from './text-of.js';

type Extras = Record<string, unknown>;

/** Where an api key travels, as Mandor holds it; anything else written is the header. */
const API_KEY_PLACES = ['header', 'query'] as const;

/** How the client authenticates against the token url; anything else written is `basic`. */
const CLIENT_AUTHS = ['basic', 'body'] as const;

const BUILDERS = new Map<string, (extras: Extras, type: string) => AuthDraft | undefined>([
    ['basic', basic],
    ['bearer', bearer],
    ['apikey', apikey],
    ['digest', digest],
    ['awsv4', awsv4],
    ['oauth2', oauth2],
]);

/**
 * The auth Mandor holds for a scheme of Postman. What cannot be held says why, and the level
 * enters with no auth: a request or a folder says `none` so it does not inherit one it was never
 * meant to send, the workspace has none. A secret written in the document does not enter.
 */
export function authConfigOf(scheme: InteropSecurityScheme, subject: AuthSubject): AuthResult {
    return checkedAuth(
        BUILDERS.get(scheme.type)?.(scheme.extras, scheme.type),
        scheme.type,
        subject,
    );
}

function basic(extras: Extras, type: string): AuthDraft {
    const password = textOf(extras['password']);

    return { auth: { type, username: textOf(extras['username']), password }, degradations: [] };
}

function bearer(extras: Extras, type: string): AuthDraft {
    const token = textOf(extras['token']);

    return { auth: { type, token }, degradations: [] };
}

function apikey(extras: Extras, type: string): AuthDraft {
    const value = textOf(extras['value']);
    const written = textOf(extras['in']);
    const where = API_KEY_PLACES.find((place) => place === written) ?? 'header';

    return { auth: { type, name: textOf(extras['key']), value, in: where }, degradations: [] };
}

function digest(extras: Extras, type: string): AuthDraft {
    const password = textOf(extras['password']);

    return { auth: { type, username: textOf(extras['username']), password }, degradations: [] };
}

function awsv4(extras: Extras, type: string): AuthDraft {
    return {
        auth: {
            type,
            accessKeyId: textOf(extras['accessKey']),
            secretAccessKey: textOf(extras['secretKey']),
            ...optionalField('region', textOf(extras['region'])),
            ...optionalField('service', textOf(extras['service'])),
            ...optionalField('sessionToken', textOf(extras['sessionToken'])),
        },
        degradations: [],
    };
}

/** A token already given, with neither addresses nor a client to get another with. */
function isHeldToken(extras: Extras): boolean {
    const asked = ['authUrl', 'accessTokenUrl', 'clientId'];

    return textOf(extras['accessToken']) !== '' && asked.every((key) => textOf(extras[key]) === '');
}

/** The prefix of the header the token travels in; Postman writes `Bearer` when none is said. */
function prefixOf(extras: Extras): string {
    return textOf(extras['headerPrefix'] ?? 'Bearer').trim();
}

/** An OAuth 2.0 that only holds a token is what it sends: a bearer, a header or a parameter. */
function heldToken(extras: Extras): AuthDraft {
    const token = textOf(extras['accessToken']);
    const prefix = prefixOf(extras);

    if (textOf(extras['addTokenTo']) === 'queryParams') {
        return keyed('access_token', token, 'query');
    }

    if (prefix === 'Bearer') {
        return { auth: { type: 'bearer', token }, degradations: [] };
    }

    return keyed('Authorization', `${prefix} ${token}`.trim(), 'header');
}

function keyed(name: string, value: string, place: 'header' | 'query'): AuthDraft {
    return { auth: { type: 'apikey', name, value, in: place }, degradations: [] };
}

/** Where and behind what a token of a flow travels, which Mandor does not choose. */
function lostOfToken(extras: Extras): Degradation[] {
    const prefix = prefixOf(extras);
    const inUrl = textOf(extras['addTokenTo']) === 'queryParams';

    return [
        ...(['', 'Bearer'].includes(prefix) ? [] : [degradation('tokenPrefixNotKept', { prefix })]),
        ...(inUrl ? [degradation('tokenPlaceNotKept')] : []),
    ];
}

function oauth2(extras: Extras): AuthDraft | undefined {
    if (isHeldToken(extras)) {
        return heldToken(extras);
    }

    const grant = textOf(extras['grant_type']);

    if (grant === 'client_credentials') {
        return clientCredentials(extras);
    }

    const flows = ['authorization_code_with_pkce', 'authorization_code', ''];

    return flows.includes(grant) ? codeFlow(extras, grant) : undefined;
}

function clientAuthOf(written: string): (typeof CLIENT_AUTHS)[number] {
    return CLIENT_AUTHS.find((clientAuth) => clientAuth === written) ?? 'basic';
}

function clientCredentials(extras: Extras): AuthDraft {
    const clientSecret = textOf(extras['clientSecret']);

    return {
        auth: {
            type: 'oauth2-client-credentials',
            tokenUrl: textOf(extras['accessTokenUrl']),
            clientId: textOf(extras['clientId']),
            clientSecret,
            clientAuth: clientAuthOf(textOf(extras['client_authentication'])),
            ...optionalField('scope', textOf(extras['scope'])),
            ...optionalField('audience', textOf(extras['audience'])),
        },
        degradations: lostOfToken(extras),
    };
}

function codeFlow(extras: Extras, grant: string): AuthDraft {
    const degradations: Degradation[] = [];
    const clientSecret = textOf(extras['clientSecret']);
    const audience = textOf(extras['audience']);
    const port = loopbackPortOf(textOf(extras['redirect_uri']), degradations, 'URI');

    if (audience !== '') {
        degradations.push(degradation('audienceNotKept', { audience }));
    }

    if (grant !== 'authorization_code_with_pkce') {
        degradations.push(degradation('pkceAlways'));
    }

    return {
        auth: {
            type: 'oauth2-code-pkce',
            authorizationUrl: textOf(extras['authUrl']),
            tokenUrl: textOf(extras['accessTokenUrl']),
            clientId: textOf(extras['clientId']),
            ...optionalField('clientSecret', clientSecret),
            ...optionalField('scope', textOf(extras['scope'])),
            ...(port === undefined ? {} : { redirectPort: port }),
        },
        degradations: [...degradations, ...lostOfToken(extras)],
    };
}
