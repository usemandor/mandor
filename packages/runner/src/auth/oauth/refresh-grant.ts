import {
    OperationProcessingError,
    processRefreshTokenResponse,
    refreshTokenGrantRequest,
} from 'oauth4webapi';

import type { OAuth2ClientCredentials, OAuth2CodePkce } from '@mandor/schema';

import {
    authorizationServerOf,
    requestOptionsOf,
    type TokenFetch,
} from './authorization-server-of.js';
import { clientAuthenticationOf } from './client-authentication.js';
import { tokenAnswerOf } from './provider-answer.js';
import { storedTokenOf, type StoredToken } from './stored-token.js';
import { tokenFailure } from './token-failure.js';

/**
 * Renews a token with the refresh token its last response carried. The level comes resolved.
 * Nothing when the server turns the refresh token down; a network that failed, a server that
 * broke or a cancellation throws, because none of them says the permission is gone.
 */
export async function requestRefresh(
    auth: OAuth2ClientCredentials | OAuth2CodePkce,
    refreshToken: string,
    signal?: AbortSignal,
    fetch?: TokenFetch,
): Promise<StoredToken | null> {
    try {
        const endpoint = authorizationServerOf({ tokenUrl: auth.tokenUrl });
        const client = { client_id: auth.clientId };
        const response = await refreshTokenGrantRequest(
            endpoint.server,
            client,
            clientAuthenticationOf(auth),
            refreshToken,
            requestOptionsOf(endpoint, signal, fetch),
        );
        const result = await processRefreshTokenResponse(
            endpoint.server,
            client,
            await tokenAnswerOf(response),
        );

        return storedTokenOf(result, Date.now(), refreshToken);
    } catch (error) {
        if (refusedByServer(error)) {
            return null;
        }

        throw tokenFailure(error);
    }
}

/** The 4xx that ask for another try later: a slow request, and too many of them. */
const TRY_LATER: ReadonlySet<number> = new Set([408, 429]);

/**
 * Whether the server answered and said no, with any other 4xx. The library hands over the status on
 * the error itself, or the whole response as its cause when the body is not an OAuth error.
 */
function refusedByServer(error: unknown): boolean {
    const answer = error instanceof OperationProcessingError ? error.cause : error;
    const status =
        typeof answer === 'object' && answer !== null && 'status' in answer ? answer.status : null;

    return typeof status === 'number' && status >= 400 && status < 500 && !TRY_LATER.has(status);
}
