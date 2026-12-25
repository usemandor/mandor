import type { OAuth2ClientCredentials, OAuth2CodePkce } from '@mandor/schema';

import { rememberSessionSecrets } from '../../secret/session-secrets.js';
import { AuthTokenError } from '../auth-token-error.js';
import { authorizationServerOf, type TokenFetch } from './authorization-server-of.js';
import { requestClientCredentials } from './client-credentials.js';
import { inFlight } from './in-flight.js';
import { requestRefresh } from './refresh-grant.js';
import type { StoredToken } from './stored-token.js';
import { tokenKeyOfAuth } from './token-key.js';
import type { TokenStore } from './token-store.js';

/** A token that dies within this long is renewed now: it would not outlive the request. */
const RENEW_MARGIN_MS = 30_000;

/**
 * Asks a person for an authorization code at a browser and trades it for a token. Only a run
 * with a window has someone to ask; the level comes resolved.
 */
export type SignIn = (
    auth: OAuth2CodePkce,
    options: { signal?: AbortSignal | undefined; fetch?: TokenFetch | undefined },
) => Promise<StoredToken>;

/** How tokens are kept on this machine and, where there is a person, how one signs in. */
export type OAuthAccess = { store: TokenStore; signIn?: SignIn | undefined };

export type TokenForInput = {
    root: string;
    workspaceId: string;
    /** The environment the send resolved against, which a token never crosses. */
    environmentId: string | null;
    /** The level with every template already resolved. */
    auth: OAuth2ClientCredentials | OAuth2CodePkce;
    /** Where the token is kept between sends, and the sign-in a flow with a person needs. */
    oauth: OAuthAccess;
    signal?: AbortSignal | undefined;
    /** A person asking again: a new token, and the attempt still waiting for them is left. */
    restart?: boolean | undefined;
    /** The network the token endpoint is reached by: the proxy and certificates of the sends. */
    fetch?: TokenFetch | undefined;
};

/**
 * The token a send applies: the cached one while it is valid, else a renewal with the refresh
 * token, else a new grant. Whatever it hands back is remembered as a secret of the session.
 */
export async function tokenFor(input: TokenForInput): Promise<StoredToken> {
    const { auth } = input;

    // Refuse an endpoint that is not to be trusted before reading anything: a cached token for
    // it would be served over a channel that must not carry one.
    authorizationServerOf({ tokenUrl: auth.tokenUrl });

    const key = tokenKeyOfAuth(auth, input.workspaceId, input.environmentId);
    const cached = input.restart === true ? null : await input.oauth.store.read(input.root, key);
    // The store is one per origin: a flow of another origin would file its token there, not here.
    const flow = JSON.stringify([input.root, key]);
    const token =
        cached !== null && isValid(cached)
            ? cached
            : await inFlight(
                  flow,
                  input.signal,
                  (cut) => renewed(cutBy(input, cut), key, cached ?? undefined, cut),
                  input.restart,
              );

    rememberSessionSecrets(
        token.refreshToken === undefined
            ? [token.accessToken]
            : [token.accessToken, token.refreshToken],
    );

    return token;
}

function isValid(token: StoredToken): boolean {
    return token.expiresAt - RENEW_MARGIN_MS > Date.now();
}

/** The same request, which also stops when a newer attempt takes its place. */
function cutBy(input: TokenForInput, cut: AbortSignal): TokenForInput {
    const signal = input.signal === undefined ? cut : AbortSignal.any([input.signal, cut]);

    return { ...input, signal };
}

function assertNotCut(cut: AbortSignal): void {
    if (cut.aborted) {
        throw new AuthTokenError('auth-cancelled', 'a newer attempt took its place');
    }
}

async function renewed(
    input: TokenForInput,
    key: string,
    stale: StoredToken | undefined,
    cut: AbortSignal,
): Promise<StoredToken> {
    const token = await refreshedOrGranted(input, stale, cut);

    // What an attempt left behind was granted is never kept.
    assertNotCut(cut);
    await input.oauth.store.write(input.root, key, token);

    return token;
}

/** A refresh token that no longer works is no reason to stop: a new grant may still do. */
async function refreshedOrGranted(
    input: TokenForInput,
    stale: StoredToken | undefined,
    cut: AbortSignal,
): Promise<StoredToken> {
    const refreshed =
        stale?.refreshToken === undefined
            ? null
            : await requestRefresh(input.auth, stale.refreshToken, input.signal, input.fetch);

    if (refreshed !== null) {
        return refreshed;
    }

    assertNotCut(cut);

    return grant(input);
}

function grant(input: TokenForInput): Promise<StoredToken> {
    if (input.auth.type === 'oauth2-client-credentials') {
        return requestClientCredentials(input.auth, input.signal, input.fetch);
    }

    if (input.oauth.signIn === undefined) {
        return Promise.reject(
            new AuthTokenError('auth-interactive', 'the flow needs a person at a browser'),
        );
    }

    return input.oauth.signIn(input.auth, { signal: input.signal, fetch: input.fetch });
}
