import {
    allowInsecureRequests,
    type AuthorizationServer,
    customFetch,
    type TokenEndpointRequestOptions,
} from 'oauth4webapi';

import { AuthTokenError } from '../auth-token-error.js';
import { reachFailure } from './reach-failure.js';
import { refusalText } from './refusal-text.js';
import { withoutCredentials } from './without-credentials.js';

/** A token endpoint that does not answer in this long is not going to. */
const REQUEST_TIMEOUT_MS = 30_000;

export type OAuthEndpoints = {
    tokenUrl: string;
    authorizationUrl?: string | undefined;
};

/** How a token request reaches its endpoint; without one, the global fetch of the runtime. */
export type TokenFetch = NonNullable<TokenEndpointRequestOptions[typeof customFetch]>;

export type EndpointServer = {
    server: AuthorizationServer;
    /** At least one endpoint is plain http: the library has to be told it may. */
    insecure: boolean;
};

/**
 * Builds the authorization server by hand from what the person wrote — there is no discovery.
 * Plain http is their call, as it is in Postman, Bruno and Insomnia.
 */
export function authorizationServerOf(endpoints: OAuthEndpoints): EndpointServer {
    const token = tokenEndpointUrl(endpoints.tokenUrl);
    const authorization =
        endpoints.authorizationUrl === undefined
            ? null
            : endpointUrl(endpoints.authorizationUrl, 'authorization');
    const server: AuthorizationServer = {
        issuer: token.origin,
        token_endpoint: token.href,
        ...(authorization === null ? {} : { authorization_endpoint: authorization.href }),
    };

    return {
        server,
        insecure: token.protocol === 'http:' || authorization?.protocol === 'http:',
    };
}

/** The same fetch, which says which host gave no answer and why. */
function reaching(send: TokenFetch): TokenFetch {
    return async (url, options) => {
        try {
            return await send(url, options);
        } catch (error) {
            throw reachFailure(url, error) ?? error;
        }
    };
}

/** The global one, asked for at each request: whoever replaces it is heard. */
const runtimeFetch: TokenFetch = (url, options) => globalThis.fetch(url, options);

/**
 * The options one token request carries: the abort of the caller, a deadline, the network it
 * goes out by, and the allowance.
 */
export function requestOptionsOf(
    endpoint: EndpointServer,
    signal: AbortSignal | undefined,
    fetch: TokenFetch | undefined,
): TokenEndpointRequestOptions {
    const deadline = AbortSignal.timeout(REQUEST_TIMEOUT_MS);

    return {
        signal: signal === undefined ? deadline : AbortSignal.any([signal, deadline]),
        [customFetch]: reaching(fetch ?? runtimeFetch),
        // Deprecated by the library to stand out: it is reached for an endpoint written in http.
        ...(endpoint.insecure ? { [allowInsecureRequests]: true } : {}),
    };
}

/** Which endpoint of a level a refusal is about. */
export type EndpointName = 'token' | 'authorization';

function refusedEndpoint(name: EndpointName, why: string): AuthTokenError {
    return new AuthTokenError('auth-token-failed', refusalText(`the ${name} endpoint ${why}`));
}

/** The token request is made by the app, and no request can carry credentials in its url. */
function tokenEndpointUrl(raw: string): URL {
    const url = endpointUrl(raw, 'token');

    if (url.username !== '' || url.password !== '') {
        throw refusedEndpoint(
            'token',
            `carries a user or a password in its url, which cannot be sent: write them as client id and client secret (${withoutCredentials(url.href)})`,
        );
    }

    return url;
}

/**
 * An endpoint the person wrote, once it is known to be one the web answers: http or https. The
 * refusal shows what was left of it once resolved, so a variable without a value is in sight.
 */
export function endpointUrl(raw: string, name: EndpointName): URL {
    const url = URL.parse(raw);

    if (url === null) {
        throw refusedEndpoint(
            name,
            raw === '' ? 'is empty' : `is not an absolute url: ${withoutCredentials(raw)}`,
        );
    }

    if (url.protocol === 'https:' || url.protocol === 'http:') {
        return url;
    }

    throw refusedEndpoint(name, `is neither http nor https: ${withoutCredentials(raw)}`);
}
